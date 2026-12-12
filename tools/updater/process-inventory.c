#define _DARWIN_C_SOURCE 1
#include <sys/types.h>
#include <sys/sysctl.h>
#include <sys/time.h>
#include <sys/proc.h>
#include <arpa/inet.h>
#include <libproc.h>
#include <errno.h>
#include <inttypes.h>
#include <limits.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define MAX_PROCESSES 32768u
#define MAX_OUTPUT (4u * 1024u * 1024u)
#define ENUMERATION_ATTEMPTS 3
#define SCAN_ATTEMPTS 8

/*
 * csops(2) is exported by libsystem_kernel but not declared by the public SDK.
 * Operation numbers and flag bits match XNU bsd/sys/codesign.h and
 * osfmk/kern/cs_blobs.h. These read-only operations are not restricted to root.
 */
int csops(pid_t pid, unsigned int ops, void *useraddr, size_t usersize);
#define HQ_CS_OPS_STATUS 0u
#define HQ_CS_OPS_CDHASH 5u
#define HQ_CS_OPS_IDENTITY 11u
#define HQ_CS_OPS_TEAMID 14u
#define HQ_CS_VALID 0x00000001u
#define HQ_CS_ADHOC 0x00000002u
#define HQ_CS_LINKER_SIGNED 0x00020000u
#define HQ_CS_PLATFORM_BINARY 0x04000000u
#define HQ_CDHASH_LENGTH 20u
#define HQ_SIGNING_TEXT_MAX 255u
#define HQ_SIGNING_HEADER 8u

static const char *failure_stage = "allocation";
static int failure_errno = 0;
static const char *failure_recheck = "not-run";
static const char *failure_path_result = NULL;
static char failure_before_class[96] = "not-run";
static char failure_recheck_class[96] = "not-run";
static uid_t failure_caller_uid = 0;
/* Set only for transient lifetime races; every other failure stays final. */
static bool failure_retryable = false;

static void stage(const char *value) {
    failure_stage = value;
    failure_errno = 0;
    failure_recheck = "not-run";
    failure_path_result = NULL;
    strcpy(failure_before_class, "not-run");
    strcpy(failure_recheck_class, "not-run");
    failure_caller_uid = 0;
    failure_retryable = false;
}

struct output {
    char *bytes;
    size_t used;
};

static bool append(struct output *out, const char *format, ...) {
    va_list arguments;
    va_start(arguments, format);
    int length = vsnprintf(out->bytes + out->used, MAX_OUTPUT - out->used + 1, format, arguments);
    va_end(arguments);
    if (length < 0 || (size_t)length > MAX_OUTPUT - out->used) return false;
    out->used += (size_t)length;
    return true;
}

static bool valid_utf8(const unsigned char *text) {
    while (*text) {
        unsigned char first = *text++;
        if (first < 0x80) continue;
        unsigned int count;
        uint32_t scalar;
        uint32_t minimum;
        if (first >= 0xc2 && first <= 0xdf) { count = 1; scalar = first & 0x1f; minimum = 0x80; }
        else if (first >= 0xe0 && first <= 0xef) { count = 2; scalar = first & 0x0f; minimum = 0x800; }
        else if (first >= 0xf0 && first <= 0xf4) { count = 3; scalar = first & 0x07; minimum = 0x10000; }
        else return false;
        for (unsigned int i = 0; i < count; i++) {
            if (*text < 0x80 || *text > 0xbf) return false;
            scalar = (scalar << 6) | (*text++ & 0x3f);
        }
        if (scalar < minimum || scalar > 0x10ffff || (scalar >= 0xd800 && scalar <= 0xdfff)) return false;
    }
    return true;
}

static bool quoted(struct output *out, const char *text) {
    if (!valid_utf8((const unsigned char *)text) || !append(out, "\"")) return false;
    for (const unsigned char *byte = (const unsigned char *)text; *byte; byte++) {
        if (*byte == '"' || *byte == '\\') {
            if (!append(out, "\\%c", *byte)) return false;
        } else if (*byte < 0x20) {
            if (!append(out, "\\u%04x", (unsigned int)*byte)) return false;
        } else {
            if (out->used == MAX_OUTPUT) return false;
            out->bytes[out->used++] = (char)*byte;
            out->bytes[out->used] = '\0';
        }
    }
    return append(out, "\"");
}

static bool valid_time(const struct timeval *time) {
    return time->tv_sec > 0 && time->tv_usec >= 0 && time->tv_usec < 1000000;
}

static bool same_time(const struct timeval *left, const struct timeval *right) {
    return left->tv_sec == right->tv_sec && left->tv_usec == right->tv_usec;
}

static bool boot_time(struct timeval *boot) {
    int mib[] = { CTL_KERN, KERN_BOOTTIME };
    size_t length = sizeof(*boot);
    int result = sysctl(mib, 2, boot, &length, NULL, 0);
    if (result != 0) failure_errno = errno;
    return result == 0 && length == sizeof(*boot) && valid_time(boot);
}

/*
 * KERN_PROC supplies birth metadata without KERN_PROCARGS2 or the same-user
 * PROC_PIDTBSDINFO restriction. These SDK-visible interfaces still require
 * native qualification. XNU ac9718fb1af618d5ce8678d0dc6e8a58f252216f:
 * bsd/kern/kern_sysctl.c (sysctl_prochandle), bsd/sys/proc.h, bsd/sys/sysctl.h.
 */
static int read_process(pid_t pid, struct kinfo_proc *information) {
    int mib[] = { CTL_KERN, KERN_PROC, KERN_PROC_PID, pid };
    size_t length = sizeof(*information);
    memset(information, 0, sizeof(*information));
    if (sysctl(mib, 4, information, &length, NULL, 0) != 0) { failure_errno = errno; return -1; }
    if (length == 0) return 0;
    if (length != sizeof(*information) || information->kp_proc.p_pid != pid) return -1;
    return 1;
}

static bool same_birth(const struct kinfo_proc *left, const struct kinfo_proc *right) {
    return left->kp_proc.p_pid == right->kp_proc.p_pid && same_time(&left->kp_proc.p_starttime, &right->kp_proc.p_starttime);
}

static bool same_lineage(const struct kinfo_proc *left, const struct kinfo_proc *right) {
    return same_birth(left, right) && left->kp_eproc.e_ppid == right->kp_eproc.e_ppid;
}

static bool same_credentials(const struct kinfo_proc *left, const struct kinfo_proc *right) {
    return left->kp_eproc.e_ucred.cr_uid == right->kp_eproc.e_ucred.cr_uid
        && left->kp_eproc.e_pcred.p_ruid == right->kp_eproc.e_pcred.p_ruid
        && left->kp_eproc.e_pcred.p_svuid == right->kp_eproc.e_pcred.p_svuid;
}

static const char *uid_label(uid_t uid, uid_t caller) {
    return uid == 0 ? "root" : uid == caller ? "caller" : "other";
}

static const char *uid_class(uid_t uid) {
    return uid_label(uid, failure_caller_uid);
}

static void process_class(const struct kinfo_proc *information, char *buffer, size_t capacity) {
    const char *state;
    switch (information->kp_proc.p_stat) {
        case SIDL: state = "idle"; break;
        case SRUN: state = "run"; break;
        case SSLEEP: state = "sleep"; break;
        case SSTOP: state = "stop"; break;
        case SZOMB: state = "zombie"; break;
        default: state = "other";
    }
    /* Fixed labels only; caller means effective UID, with root taking precedence. */
    snprintf(buffer, capacity, "%s,%s,%s,%s,%s,%s,%s,%s",
        information->kp_proc.p_pid == 1 ? "pid1" : "other",
        information->kp_eproc.e_ppid == 0 ? "zero" : "nonzero",
        information->kp_proc.p_flag & P_SYSTEM ? "yes" : "no",
        information->kp_proc.p_flag & P_WEXIT ? "yes" : "no", state,
        uid_class(information->kp_eproc.e_ucred.cr_uid),
        uid_class(information->kp_eproc.e_pcred.p_ruid),
        uid_class(information->kp_eproc.e_pcred.p_svuid));
}

enum lifetime { LIFETIME_LIVE = 0, LIFETIME_ABSENT = 1, LIFETIME_ZOMBIE = 2 };

/* One immediate recheck classifies only this birth; uncertainty and PID reuse still fail closed. */
static enum lifetime lifetime(const struct kinfo_proc *expected) {
    struct kinfo_proc current;
    int found = read_process(expected->kp_proc.p_pid, &current);
    if (found == 0) return LIFETIME_ABSENT;
    if (found == 1 && same_birth(expected, &current) && current.kp_proc.p_stat == SZOMB) return LIFETIME_ZOMBIE;
    failure_recheck = found < 0 ? "unavailable" : same_birth(expected, &current) ? "same-live" : "reused";
    if (failure_path_result) {
        if (found == 1 && same_birth(expected, &current)) process_class(&current, failure_recheck_class, sizeof(failure_recheck_class));
        else strcpy(failure_recheck_class, "unknown");
    }
    /* A reused PID or an exiting same birth is a transient lifetime race. */
    if (found == 1 && (!same_birth(expected, &current) || (current.kp_proc.p_flag & P_WEXIT))) failure_retryable = true;
    return LIFETIME_LIVE;
}

static bool executable_path(const struct kinfo_proc *expected, char *buffer) {
    memset(buffer, 0, PROC_PIDPATHINFO_MAXSIZE);
    errno = 0;
    int length = proc_pidpath(expected->kp_proc.p_pid, buffer, PROC_PIDPATHINFO_MAXSIZE);
    if (length <= 0) failure_errno = errno;
    bool valid = length > 0 && length < PROC_PIDPATHINFO_MAXSIZE && buffer[0] == '/' && strnlen(buffer, PROC_PIDPATHINFO_MAXSIZE) < PROC_PIDPATHINFO_MAXSIZE;
    if (!valid) {
        failure_path_result = length == 0 ? "zero" : length < 0 ? "negative" : "invalid-positive";
        failure_caller_uid = geteuid();
        process_class(expected, failure_before_class, sizeof(failure_before_class));
    }
    return valid;
}

/*
 * Only an exact ENOENT with a zero-length result on a same-birth live process
 * means the executable vnode has no current name. Every other result fails closed.
 */
static bool unlinked_executable(int path_errno) {
    return path_errno == ENOENT && failure_path_result && strcmp(failure_path_result, "zero") == 0
        && strcmp(failure_recheck, "same-live") == 0;
}

struct attestation {
    bool ok;
    bool valid;
    bool platform;
    bool adhoc;
    bool has_identifier;
    bool has_team;
    bool has_cdhash;
    char identifier[HQ_SIGNING_TEXT_MAX + 1];
    char team[HQ_SIGNING_TEXT_MAX + 1];
    unsigned char cdhash[HQ_CDHASH_LENGTH];
};

enum attestation_read { READ_GONE = -1, READ_UNAVAILABLE = 0, READ_PRESENT = 1, READ_ABSENT = 2 };

static bool signing_text(const char *text, size_t length) {
    if (length == 0 || length > HQ_SIGNING_TEXT_MAX) return false;
    for (size_t index = 0; index < length; index++) {
        unsigned char byte = (unsigned char)text[index];
        if (byte < 0x20 || byte == 0x7f) return false;
    }
    return valid_utf8((const unsigned char *)text);
}

/*
 * CS_OPS_IDENTITY and CS_OPS_TEAMID return an 8-byte header whose second word
 * is the big-endian total length (header, text and NUL), then the text.
 */
static enum attestation_read signing_string(pid_t pid, unsigned int operation, char *destination) {
    unsigned char buffer[HQ_SIGNING_HEADER + HQ_SIGNING_TEXT_MAX + 1];
    memset(buffer, 0, sizeof(buffer));
    errno = 0;
    if (csops(pid, operation, buffer, sizeof(buffer)) != 0) {
        int error = errno;
        if (error == ESRCH) return READ_GONE;
        /* EINVAL: not dynamically valid; ENOENT: no identity of this kind. */
        return error == EINVAL || error == ENOENT ? READ_ABSENT : READ_UNAVAILABLE;
    }
    uint32_t declared;
    memcpy(&declared, buffer + 4, sizeof(declared));
    declared = ntohl(declared);
    const char *text = (const char *)buffer + HQ_SIGNING_HEADER;
    size_t length = strnlen(text, HQ_SIGNING_TEXT_MAX + 1);
    if (length > HQ_SIGNING_TEXT_MAX || declared != HQ_SIGNING_HEADER + length + 1 || !signing_text(text, length)) return READ_UNAVAILABLE;
    memcpy(destination, text, length + 1);
    return READ_PRESENT;
}

/* Returns false only when the process disappeared during attestation. */
static bool attest(pid_t pid, struct attestation *result) {
    memset(result, 0, sizeof(*result));
    uint32_t flags = 0;
    errno = 0;
    if (csops(pid, HQ_CS_OPS_STATUS, &flags, sizeof(flags)) != 0) {
        if (errno == ESRCH) return false;
        return true;
    }
    result->ok = true;
    result->valid = (flags & HQ_CS_VALID) != 0;
    result->platform = result->valid && (flags & HQ_CS_PLATFORM_BINARY) != 0;
    enum attestation_read identifier = signing_string(pid, HQ_CS_OPS_IDENTITY, result->identifier);
    enum attestation_read team = signing_string(pid, HQ_CS_OPS_TEAMID, result->team);
    errno = 0;
    int hashed = csops(pid, HQ_CS_OPS_CDHASH, result->cdhash, sizeof(result->cdhash));
    int hash_errno = errno;
    if (identifier == READ_GONE || team == READ_GONE || (hashed != 0 && hash_errno == ESRCH)) return false;
    result->has_identifier = identifier == READ_PRESENT;
    result->has_team = team == READ_PRESENT;
    result->has_cdhash = hashed == 0;
    /* Valid code always has an identity and a CodeDirectory hash; missing parts are unexplained. */
    if (identifier == READ_UNAVAILABLE || team == READ_UNAVAILABLE || (result->valid && (!result->has_identifier || !result->has_cdhash))) {
        memset(result, 0, sizeof(*result));
        return true;
    }
    if (!result->has_cdhash) memset(result->cdhash, 0, sizeof(result->cdhash));
    /*
     * macOS 26.3 process flags omit CS_ADHOC for codesign -s - processes, so
     * ad hoc also covers linker signatures and any non-platform code without
     * a team identifier: none of these carry certificate attribution.
     */
    result->adhoc = result->valid && ((flags & (HQ_CS_ADHOC | HQ_CS_LINKER_SIGNED)) != 0 || (!result->platform && !result->has_team));
    return true;
}

static bool same_attestation(const struct attestation *left, const struct attestation *right) {
    return memcmp(left, right, sizeof(*left)) == 0;
}

enum inspection { INSPECT_FAILED = -1, INSPECT_ABSENT = 0, INSPECT_ZOMBIE = 1, INSPECT_RESOLVED = 2, INSPECT_UNRESOLVED = 3 };

struct observation {
    struct kinfo_proc after;
    bool resolved;
    char path[PROC_PIDPATHINFO_MAXSIZE];
    struct attestation attestation;
};

static enum inspection settled(enum lifetime state) {
    return state == LIFETIME_ABSENT ? INSPECT_ABSENT : state == LIFETIME_ZOMBIE ? INSPECT_ZOMBIE : INSPECT_FAILED;
}

static enum inspection race(void) {
    failure_retryable = true;
    return INSPECT_FAILED;
}

/* Reads one executable path; on failure classifies the birth or admits only an unlinked live executable. */
static enum inspection path_or_unlinked(const struct kinfo_proc *expected, char *buffer, struct attestation *attestation) {
    if (executable_path(expected, buffer)) return INSPECT_RESOLVED;
    int original_errno = failure_errno;
    enum lifetime state = lifetime(expected);
    if (state != LIFETIME_LIVE) return settled(state);
    failure_errno = original_errno;
    if (original_errno == ESRCH) failure_retryable = true;
    if (!unlinked_executable(original_errno)) return INSPECT_FAILED;
    stage("attestation");
    if (!attest(expected->kp_proc.p_pid, attestation)) {
        state = lifetime(expected);
        return state != LIFETIME_LIVE ? settled(state) : race();
    }
    return INSPECT_UNRESOLVED;
}

/*
 * Every admitted row has a stable birth, parent and executable across three
 * KERN_PROC reads. An unlinked live executable additionally keeps the same
 * credentials and the same code-signing attestation across both reads.
 */
static enum inspection inspect(pid_t pid, const struct kinfo_proc *listed, struct observation *seen) {
    struct kinfo_proc before;
    struct kinfo_proc middle;
    char first_path[PROC_PIDPATHINFO_MAXSIZE];
    struct attestation first;
    memset(seen, 0, sizeof(*seen));
    memset(&first, 0, sizeof(first));
    stage("process-before");
    int found = read_process(pid, &before);
    if (found == 0) return INSPECT_ABSENT;
    if (found < 0) return INSPECT_FAILED;
    if (listed && !same_birth(listed, &before)) return race();
    stage("process-identity");
    if (!valid_time(&before.kp_proc.p_starttime) || before.kp_eproc.e_ppid < 0) return INSPECT_FAILED;
    stage("zombie-before");
    if (before.kp_proc.p_stat == SZOMB) return settled(lifetime(&before));
    stage("path-before");
    enum inspection first_result = path_or_unlinked(&before, first_path, &first);
    if (first_result != INSPECT_RESOLVED && first_result != INSPECT_UNRESOLVED) return first_result;
    stage("process-middle");
    found = read_process(pid, &middle);
    if (found == 0) return INSPECT_ABSENT;
    if (found < 0) return INSPECT_FAILED;
    if (!same_lineage(&before, &middle) || (first_result == INSPECT_UNRESOLVED && !same_credentials(&before, &middle))) return race();
    stage("zombie-middle");
    if (middle.kp_proc.p_stat == SZOMB) return settled(lifetime(&middle));
    stage("path-after");
    enum inspection second_result = path_or_unlinked(&middle, seen->path, &seen->attestation);
    if (second_result != INSPECT_RESOLVED && second_result != INSPECT_UNRESOLVED) return second_result;
    /* A name that appears, vanishes or changes between reads is an exec or rename race. */
    if (first_result != second_result) return race();
    if (first_result == INSPECT_RESOLVED && strcmp(first_path, seen->path) != 0) return race();
    if (first_result == INSPECT_UNRESOLVED) {
        stage("attestation");
        if (!same_attestation(&first, &seen->attestation)) return race();
    }
    stage("process-after");
    found = read_process(pid, &seen->after);
    if (found == 0) return INSPECT_ABSENT;
    if (found < 0) return INSPECT_FAILED;
    if (!same_lineage(&middle, &seen->after) || (first_result == INSPECT_UNRESOLVED && !same_credentials(&middle, &seen->after))) return race();
    stage("zombie-after");
    if (seen->after.kp_proc.p_stat == SZOMB) return settled(lifetime(&seen->after));
    seen->resolved = first_result == INSPECT_RESOLVED;
    return first_result;
}

static bool hex(struct output *out, const unsigned char *bytes, size_t length) {
    if (!append(out, "\"")) return false;
    for (size_t index = 0; index < length; index++) if (!append(out, "%02x", (unsigned int)bytes[index])) return false;
    return append(out, "\"");
}

static bool optional_text(struct output *out, bool present, const char *text) {
    return present ? quoted(out, text) : append(out, "null");
}

/* Writes the identity members shared by full-scan rows and targeted present/unresolved records. */
static bool identity_members(struct output *out, pid_t pid, const struct observation *seen, const struct timeval *boot) {
    const struct kinfo_proc *after = &seen->after;
    if (!append(out, "\"pid\":%jd,\"ppid\":%jd,\"start\":\"%jd:%06jd\",\"boot\":\"%jd:%06jd\",\"executable\":", (intmax_t)pid, (intmax_t)after->kp_eproc.e_ppid, (intmax_t)after->kp_proc.p_starttime.tv_sec, (intmax_t)after->kp_proc.p_starttime.tv_usec, (intmax_t)boot->tv_sec, (intmax_t)boot->tv_usec)) return false;
    if (seen->resolved) return quoted(out, seen->path);
    uid_t caller = geteuid();
    const struct attestation *signature = &seen->attestation;
    if (!append(out, "null,\"pathError\":\"ENOENT\",\"uidClass\":{\"effective\":\"%s\",\"real\":\"%s\",\"saved\":\"%s\"},\"csops\":{\"ok\":%s,\"valid\":%s,\"platform\":%s,\"adhoc\":%s,\"identifier\":",
        uid_label(after->kp_eproc.e_ucred.cr_uid, caller), uid_label(after->kp_eproc.e_pcred.p_ruid, caller), uid_label(after->kp_eproc.e_pcred.p_svuid, caller),
        signature->ok ? "true" : "false", signature->valid ? "true" : "false", signature->platform ? "true" : "false", signature->adhoc ? "true" : "false")) return false;
    if (!optional_text(out, signature->has_identifier, signature->identifier) || !append(out, ",\"teamId\":")) return false;
    if (!optional_text(out, signature->has_team, signature->team) || !append(out, ",\"cdhash\":")) return false;
    if (!(signature->has_cdhash ? hex(out, signature->cdhash, sizeof(signature->cdhash)) : append(out, "null"))) return false;
    return append(out, "}");
}

static bool list_processes(struct kinfo_proc **information, size_t *count) {
    int mib[] = { CTL_KERN, KERN_PROC, KERN_PROC_ALL, 0 };
    for (int attempt = 0; attempt < ENUMERATION_ATTEMPTS; attempt++) {
        size_t needed = 0;
        if (sysctl(mib, 4, NULL, &needed, NULL, 0) != 0) { failure_errno = errno; return false; }
        if (needed == 0 || needed > MAX_PROCESSES * sizeof(struct kinfo_proc)) return false;
        size_t capacity = needed + 32 * sizeof(struct kinfo_proc);
        if (capacity > MAX_PROCESSES * sizeof(struct kinfo_proc)) capacity = MAX_PROCESSES * sizeof(struct kinfo_proc);
        struct kinfo_proc *buffer = calloc(1, capacity);
        if (!buffer) { failure_errno = ENOMEM; return false; }
        size_t length = capacity;
        if (sysctl(mib, 4, buffer, &length, NULL, 0) == 0) {
            if (length == 0 || length > capacity || length % sizeof(struct kinfo_proc) != 0) { free(buffer); return false; }
            *information = buffer;
            *count = length / sizeof(struct kinfo_proc);
            return true;
        }
        int error = errno;
        failure_errno = error;
        free(buffer);
        if (error != ENOMEM) return false;
    }
    return false;
}

static void reset(struct output *out) {
    out->used = 0;
    out->bytes[0] = '\0';
}

/* One complete host scan. Failures leave the closed diagnostic and retry class in the globals. */
static bool scan(struct output *out, const struct timeval *boot) {
    struct kinfo_proc *processes = NULL;
    size_t count = 0;
    bool first = true;
    bool observed_self = false;
    bool complete = false;
    reset(out);
    stage("enumeration");
    if (!list_processes(&processes, &count)) goto done;
    stage("output");
    if (!append(out, "{\"schemaVersion\":2,\"complete\":true,\"boot\":\"%jd:%06jd\",\"processes\":[", (intmax_t)boot->tv_sec, (intmax_t)boot->tv_usec)) goto done;
    for (size_t index = 0; index < count; index++) {
        const struct kinfo_proc *listed = &processes[index];
        pid_t pid = listed->kp_proc.p_pid;
        if (pid == 0) {
            struct kinfo_proc kernel;
            stage("process-before");
            int found = read_process(pid, &kernel);
            if (found == 0) continue;
            if (found < 0) goto done;
            if (!same_birth(listed, &kernel)) { failure_retryable = true; goto done; }
            stage("kernel");
            /* Kernel classification uses metadata, never a mutable process name. */
            if (!(kernel.kp_proc.p_flag & P_SYSTEM) || kernel.kp_eproc.e_ppid != 0) goto done;
            continue;
        }
        if (pid < 0) { stage("process-identity"); goto done; }
        struct observation seen;
        enum inspection result = inspect(pid, listed, &seen);
        if (result == INSPECT_FAILED) goto done;
        if (result == INSPECT_ABSENT || result == INSPECT_ZOMBIE) continue;
        if (pid == getpid()) {
            /* The observer must name its own executable; an unlinked observer is not admitted. */
            if (!seen.resolved) { stage("observer"); goto done; }
            observed_self = true;
        }
        stage("output");
        if (!first && !append(out, ",")) goto done;
        first = false;
        if (!append(out, "{") || !identity_members(out, pid, &seen, boot) || !append(out, "}")) goto done;
    }
    stage("observer");
    if (!observed_self) goto done;
    complete = true;
done:
    free(processes);
    return complete;
}

/* The observer proves it is the caller's exact completed child before describing one target PID. */
static bool observe_target(struct output *out, const struct timeval *boot, pid_t target) {
    struct kinfo_proc observer;
    char observer_path[PROC_PIDPATHINFO_MAXSIZE];
    reset(out);
    stage("observer");
    pid_t self = getpid();
    if (read_process(self, &observer) != 1 || !valid_time(&observer.kp_proc.p_starttime) || observer.kp_eproc.e_ppid != getppid() || observer.kp_eproc.e_ppid <= 0) return false;
    memset(observer_path, 0, sizeof(observer_path));
    errno = 0;
    int length = proc_pidpath(self, observer_path, sizeof(observer_path));
    if (length <= 0) failure_errno = errno;
    if (length <= 0 || length >= PROC_PIDPATHINFO_MAXSIZE || observer_path[0] != '/') return false;
    struct observation seen;
    enum inspection result = inspect(target, NULL, &seen);
    if (result == INSPECT_FAILED) return false;
    stage("output");
    if (!append(out, "{\"schemaVersion\":2,\"mode\":\"pid\",\"boot\":\"%jd:%06jd\",\"observer\":{\"pid\":%jd,\"ppid\":%jd,\"executable\":", (intmax_t)boot->tv_sec, (intmax_t)boot->tv_usec, (intmax_t)self, (intmax_t)observer.kp_eproc.e_ppid)) return false;
    if (!quoted(out, observer_path) || !append(out, "},\"target\":{")) return false;
    if (result == INSPECT_ABSENT || result == INSPECT_ZOMBIE) {
        if (!append(out, "\"status\":\"%s\",\"pid\":%jd", result == INSPECT_ABSENT ? "absent" : "zombie", (intmax_t)target)) return false;
    } else if (!append(out, "\"status\":\"%s\",", result == INSPECT_RESOLVED ? "present" : "unresolved") || !identity_members(out, target, &seen, boot)) return false;
    return append(out, "}");
}

static bool parse_pid(const char *text, pid_t *pid) {
    size_t length = strlen(text);
    if (length == 0 || length > 10 || text[0] == '0') return false;
    long long value = 0;
    for (size_t index = 0; index < length; index++) {
        if (text[index] < '0' || text[index] > '9') return false;
        value = value * 10 + (text[index] - '0');
    }
    if (value < 1 || value > INT_MAX) return false;
    *pid = (pid_t)value;
    return true;
}

int main(int argc, char **argv) {
    pid_t target = 0;
    bool targeted = argc == 3 && strcmp(argv[1], "--pid") == 0 && parse_pid(argv[2], &target);
    if (argc != 1 && !targeted) { fputs("HQ process inventory accepts no arguments, or --pid with one positive decimal PID.\n", stderr); return 2; }
    struct timeval boot;
    struct timeval boot_after;
    struct output out = { .bytes = calloc(1, MAX_OUTPUT + 1), .used = 0 };
    int result = 2;
    if (!out.bytes) { failure_errno = ENOMEM; goto failure; }
    stage("boot");
    if (!boot_time(&boot)) goto failure;
    bool observed = false;
    /* Fresh attempts absorb only transient lifetime races; the last failure is reported unchanged. */
    for (int attempt = 0; attempt < SCAN_ATTEMPTS; attempt++) {
        observed = targeted ? observe_target(&out, &boot, target) : scan(&out, &boot);
        if (observed || !failure_retryable) break;
    }
    if (!observed) goto failure;
    stage("boot-after");
    if (!boot_time(&boot_after) || !same_time(&boot, &boot_after)) goto failure;
    stage("output");
    if (!append(&out, targeted ? "}\n" : "]}\n")) goto failure;
    if (fwrite(out.bytes, 1, out.used, stdout) != out.used || fflush(stdout) != 0) { failure_errno = errno; goto failure; }
    result = 0;
    goto finish;
failure:
    /* Fixed classes and bounded original errno expose no process identities or paths. */
    fprintf(stderr, "HQ inventory failure: stage=%s errno=%d recheck=%s", failure_stage, failure_errno >= 0 && failure_errno <= 4095 ? failure_errno : 0, failure_recheck);
    if (failure_path_result) fprintf(stderr, " path-result=%s before=%s recheck-class=%s", failure_path_result, failure_before_class, failure_recheck_class);
    fputc('\n', stderr);
finish:
    free(out.bytes);
    return result;
}

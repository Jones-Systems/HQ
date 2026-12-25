set -eu
W=$(mktemp -d /dev/shm/wikipart.XXXX); trap 'rm -rf "$W"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=a GIT_AUTHOR_EMAIL=a@example.invalid GIT_COMMITTER_NAME=a GIT_COMMITTER_EMAIL=a@example.invalid
git init -q -b main $W/src; cd $W/src; echo '# A' > a.md; echo '# B' > b.md; git add .; git commit -qm x; git config uploadpack.allowFilter true
git clone -q --bare --filter=blob:none file://$W/src $W/p.git
echo "ls-tree with lazy fetch disabled:"; GIT_NO_LAZY_FETCH=1 git --git-dir=$W/p.git ls-tree -r -l -z main | tr '\0' '\n'; echo "exit ${PIPESTATUS[0]}"
git --git-dir=$W/p.git config remote.origin.url https://example.invalid/synthetic/wiki.git
cat > $W/x.ts <<EOT
import { createMemoryIndexStore, createNodeGitObjectSource, createWikiHost } from '/home/user/hq-wt/wiki/modules/wiki/core/src/index.ts';
const p = { namespace: 'bl', gitDir: '$W/p.git', expectedRemote: 'https://example.invalid/synthetic/wiki.git', ref: 'main', rootPrefix: '', pageExtensions: ['.md'], fieldMappings: {}, topicMode: 'none' };
const s = createNodeGitObjectSource(p);
const pin = await s.resolvePin(); console.log(JSON.stringify(pin));
if (pin.ok) console.log(JSON.stringify(await s.listTree(pin.value.commit)));
const h = createWikiHost({ profiles: [p], sources: { bl: s }, store: createMemoryIndexStore(), clock: { now: () => Date.now() } });
console.log(JSON.stringify(await h.refresh(), null, 1)); await s.close();
EOT
node $W/x.ts

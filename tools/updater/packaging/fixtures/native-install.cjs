'use strict';

async function main() {
  let report = () => false;
  try { report = require('./native-diagnostics.cjs').fixtureReporter(__dirname, 'installer'); } catch {}
  let failureStage = 'setup-error';
  let prepareFailure;
  try {
    report('entered');
    const { readJson, validateInstallation, ensure, UpdateError } = require('../tools/updater/contract.cjs');
    const { prepareInstallation, activatePrepared } = require('../tools/updater/installer.cjs');
    const { createNativeAdapter } = require('../tools/updater/native.cjs');

    failureStage = 'input-error';
    ensure(process.argv.length === 3, 'Synthetic installation requires one exact input file');
    const input = await readJson(process.argv[2]);
    report('input-read');
    const record = validateInstallation(input.record);
    ensure(record.synthetic, 'Native fixture cannot install a production identity');
    report('input-validated');

    failureStage = 'prepare-error';
    report('prepare-started');
    const native = createNativeAdapter();
    const observeFailure = (method, operation) => async (...args) => {
      try {
        return await native[method](...args);
      } catch (error) {
        prepareFailure = { error, operation, UpdateError };
        throw error;
      }
    };
    const prepared = await prepareInstallation({ record, candidate: input.candidate, mode: 'fresh' }, {
      native: { ...native, identity: observeFailure('identity', 'identity'), processTable: observeFailure('processTable', 'process-table') },
    });
    report('prepared');

    failureStage = 'activation-error';
    report('activation-started');
    await activatePrepared(prepared.record);
    report('activated');
  } catch (error) {
    const failure = prepareFailure && Object.is(prepareFailure.error, error) ? prepareFailure : undefined;
    report(failureStage, error, failure?.operation, failure?.UpdateError);
    throw error;
  }
}

main().then(() => { process.exitCode = 0; }).catch(error => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });

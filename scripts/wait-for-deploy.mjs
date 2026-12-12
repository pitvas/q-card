// Ждёт, пока API отдаст версию выкатываемого коммита и рабочую базу.
// Render Free собирает и будит сервис несколько минут, поэтому опрос, а не один запрос.
const { HEALTH_URL, EXPECTED_VERSION } = process.env;
if (!HEALTH_URL || !EXPECTED_VERSION) {
  console.error('HEALTH_URL and EXPECTED_VERSION are required');
  process.exit(1);
}

const deadline = Date.now() + 20 * 60_000;
while (Date.now() < deadline) {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(60_000) });
    const body = await response.json();
    console.log(`${response.status} version=${body.version} db=${body.db}`);
    if (response.ok && body.version === EXPECTED_VERSION && body.db === 'ok') {
      process.exit(0);
    }
  } catch (error) {
    console.log(`not ready: ${error instanceof Error ? error.message : String(error)}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 15_000));
}
console.error(`Timed out waiting for ${HEALTH_URL} to report ${EXPECTED_VERSION}`);
process.exit(1);

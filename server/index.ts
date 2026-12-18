import { createApp } from "./app";
import { config } from "./config";
import { initDb } from "./db";

async function main() {
  const { port } = config();
  await initDb();
  createApp().listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

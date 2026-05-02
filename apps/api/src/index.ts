import { createApiApp } from "./app.js";
import { assertApiRuntimeConfig } from "./config/runtime.js";

assertApiRuntimeConfig();

const app = await createApiApp();

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

await app.listen({ host, port });

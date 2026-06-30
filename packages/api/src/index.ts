import { getConfig } from "./config/env.js";
import { buildServer } from "./server.js";

const config = getConfig();
const app = buildServer();

app
  .listen({ port: config.PORT, host: "0.0.0.0" })
  .then(() => app.log.info(`SIA API listening on :${config.PORT}`))
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });

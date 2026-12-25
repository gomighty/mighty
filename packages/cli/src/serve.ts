import { start } from "./node";
import { readProject } from "./project";

const project = await readProject();
await start(
  Number(process.argv[2]),
  project.adapter === "hono",
  process.env.NODE_ENV === "development",
  "127.0.0.1",
);

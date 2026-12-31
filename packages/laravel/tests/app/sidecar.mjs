import { startSidecar } from "@gomighty/laravel";

startSidecar({ mode: process.argv[2] ?? "development" }).on("listening", () =>
  console.log("Listening"),
);

import { startSidecar } from "@gomighty/laravel";

startSidecar({ mode: "development" }).on("listening", () => console.log("Listening"));

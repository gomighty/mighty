import mighty from "@gomighty/laravel/astro";
import { defineConfig } from "astro/config";

export default defineConfig({ output: "server", adapter: mighty() });

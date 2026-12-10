import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "@/index.css";
import { newQueryClient } from "@/lib/queryClient";
import { routes } from "@/router";

async function start() {
  // Vite replaces MODE at build time, so the production bundle drops this branch and the demo data with it.
  if (import.meta.env.MODE === "demo") {
    const { worker } = await import("../demo/handlers");
    await worker.start({ onUnhandledRequest: "bypass", quiet: true });
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={newQueryClient()}>
        <RouterProvider router={createBrowserRouter(routes)} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start();

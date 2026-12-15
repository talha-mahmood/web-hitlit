import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import RootGate from "./routes/RootGate";
import AlertHost from "./components/ui/AlertHost";
import RequestErrorBanner from "./components/RequestErrorBanner";
import ThemeRoot from "./components/ThemeRoot";
import { classifyRequestError } from "@app/lib/network/requestTimeout";

// Same defaults as the app's QueryClient.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // One automatic retry for a dropped connection, except for a request
      // that already hit the time limit: RequestErrorBanner offers Retry then.
      retry: (failureCount, error) => {
        const kind = classifyRequestError(error);
        if (kind === "timeout" || kind === "cancelled") return false;
        return failureCount < 1;
      },
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeRoot>
          <RootGate />
          <AlertHost />
          <RequestErrorBanner />
        </ThemeRoot>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

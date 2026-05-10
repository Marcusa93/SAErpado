import { AppRouter } from "@/app/router";
import { AuthProvider } from "@/app/providers/AuthProvider";
import { BulkSyncAutomationProvider } from "@/app/providers/BulkSyncAutomationProvider";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { ThemeProvider } from "@/app/providers/ThemeProvider";

export default function App() {
  return (
    <ThemeProvider>
      <QueryProvider>
        <AuthProvider>
          <BulkSyncAutomationProvider>
            <AppRouter />
          </BulkSyncAutomationProvider>
        </AuthProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}

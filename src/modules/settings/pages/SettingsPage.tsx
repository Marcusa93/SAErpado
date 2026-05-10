import { EmailRulesForm } from "../components/EmailRulesForm";
import { SyncSettingsForm } from "../components/SyncSettingsForm";

export function SettingsPage() {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <SyncSettingsForm />
        <EmailRulesForm />
      </div>
    </div>
  );
}

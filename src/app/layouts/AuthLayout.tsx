import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-10">
      <div className="panel-strong w-full max-w-md rounded-xl p-8">
        <Outlet />
      </div>
    </div>
  );
}

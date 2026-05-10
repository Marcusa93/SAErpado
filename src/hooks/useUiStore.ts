import { create } from "zustand";

interface UiState {
  selectedNotificationId?: string;
  setSelectedNotificationId: (notificationId?: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  selectedNotificationId: undefined,
  setSelectedNotificationId: (selectedNotificationId) => {
    set({ selectedNotificationId });
  }
}));

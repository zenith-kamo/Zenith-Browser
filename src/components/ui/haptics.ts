import * as Haptics from 'expo-haptics';

export const haptics = {
  tap(): void {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  },
  select(): void {
    void Haptics.selectionAsync();
  },
  press(): void {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  },
  success(): void {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  },
  warning(): void {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  },
  error(): void {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  },
};

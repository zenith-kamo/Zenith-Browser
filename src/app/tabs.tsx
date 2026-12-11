import { router } from 'expo-router';

import { TabsGrid } from '@/features/tabs/tabs-grid';

export default function TabsScreen() {
  return <TabsGrid visible onClose={() => router.back()} />;
}

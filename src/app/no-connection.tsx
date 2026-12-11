import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export default function NoConnectionScreen() {
  return (
    <PlaceholderScreen
      title="No internet"
      description="Shown when there is no connection. Premium members can open their downloaded boards offline."
    />
  );
}

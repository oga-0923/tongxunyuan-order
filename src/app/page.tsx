import { HomeView } from "@/components/home";
import { loadMenu } from "@/lib/server/rpc";
export default async function Home() {
  const { settings } = await loadMenu();
  return <HomeView settings={settings} />;
}

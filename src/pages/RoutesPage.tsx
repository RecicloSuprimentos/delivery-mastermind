import { Navigation } from "@/components/Navigation";
import { RoutesList } from "@/components/routes/RoutesList";
import { useRealtimeServices } from "@/hooks/useRealtimeServices";

const RoutesPage = () => {
  useRealtimeServices();

  return (
    <div className="min-h-screen bg-vibe-bg">
      <Navigation />
      <main className="container mx-auto px-4 pt-[73px]">
        <RoutesList />
      </main>
    </div>
  );
};

export default RoutesPage;

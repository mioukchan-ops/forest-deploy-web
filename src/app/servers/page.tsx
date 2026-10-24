import { ServiceManagement } from "@/components/service-management";

export default async function ServersPage({ searchParams }: { searchParams: Promise<{ target?: string | string[] }> }) {
  const target = (await searchParams).target === "prod" ? "prod" : "dev";
  return <ServiceManagement key={target} resource="server" initialTarget={target} />;
}

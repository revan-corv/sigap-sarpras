import { headers } from "next/headers";
import HomeClient from "./home-client";

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <HomeClient nonce={nonce} />;
}

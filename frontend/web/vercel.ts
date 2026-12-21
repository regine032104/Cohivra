// Only a deploy-time administrator can set the origin. Never use browser input.
import { websiteConfig } from "./hosting";

export const config = websiteConfig(process.env.COHIVRA_API_ORIGIN, process.env.VITE_DIRECT_SUPABASE === "1");

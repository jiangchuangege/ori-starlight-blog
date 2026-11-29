import { taxonomyCollection } from "@/lib/taxonomy";
const handlers = taxonomyCollection("tags");
export const GET = handlers.GET;
export const POST = handlers.POST;

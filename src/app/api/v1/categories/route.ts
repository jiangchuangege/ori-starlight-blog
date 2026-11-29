import { taxonomyCollection } from "@/lib/taxonomy";
const handlers = taxonomyCollection("categories");
export const GET = handlers.GET;
export const POST = handlers.POST;

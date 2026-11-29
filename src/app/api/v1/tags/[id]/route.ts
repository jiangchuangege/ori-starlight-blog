import { taxonomyItem } from "@/lib/taxonomy";
const handlers = taxonomyItem("tags");
export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;

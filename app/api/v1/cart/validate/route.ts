import { z } from "zod";
import { apiJson, handleApi, readJsonBody } from "@/lib/api/v1/http";
import { priceCart } from "@/lib/cart-pricing";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(999),
      }),
    )
    .max(60),
});

/** Public cart validation (prices, discounts, stock warnings). */
export async function POST(request: Request) {
  return handleApi(async () => {
    const body = bodySchema.parse(await readJsonBody(request));
    const pricing = await priceCart(body.items);
    return apiJson(pricing);
  });
}

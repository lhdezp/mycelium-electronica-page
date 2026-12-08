import { NextResponse } from "next/server";
import { z } from "zod";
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

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "El pedido enviado no es válido." },
        { status: 400 },
      );
    }

    const pricing = await priceCart(parsed.data.items);
    return NextResponse.json(pricing);
  } catch {
    return NextResponse.json(
      { error: "No pudimos validar el pedido. Intenta nuevamente." },
      { status: 500 },
    );
  }
}

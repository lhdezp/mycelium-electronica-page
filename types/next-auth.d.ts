import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface User {
    username?: string;
    role?: Role;
  }

  interface Session {
    user: {
      id: string;
      username: string;
      name: string;
      role: Role;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    username?: string;
    role?: Role;
  }
}

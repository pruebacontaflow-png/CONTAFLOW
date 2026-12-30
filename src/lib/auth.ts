import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import db from "@/lib/db";

/** Empresas activas a las que entra el usuario. Sin filas en usuario_empresas entra solo a la empresa 1 (lo que pasaba antes de la multiempresa). */
export async function empresasDelUsuario(userId: number): Promise<number[]> {
  const filas = await db.all(
    `SELECT ue.empresa_id AS id FROM usuario_empresas ue JOIN empresas e ON e.id=ue.empresa_id WHERE ue.usuario_id=? AND e.activa=1 ORDER BY ue.empresa_id`, [Number(userId)]);
  const ids = filas.map(f => Number(f.id));
  return ids.length ? ids : [1];
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        username: { label: "Usuario", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null;

        try {
          // Buscar usuario en la base de datos
          const user = await db.get(
            `SELECT * FROM usuarios WHERE username = ? AND activo = 1`,
            [credentials.username]
          );

          if (!user) return null;

          // Verificar contraseña con bcrypt
          const passwordValid = await bcrypt.compare(
            credentials.password,
            String(user.password_hash)
          );

          if (!passwordValid) return null;

          let permisos: string[] = [];
          try { permisos = JSON.parse(String(user.permisos || "[]")); } catch { permisos = []; }

          return {
            id: String(user.id),
            name: String(user.username),
            email: `${user.username}@contaflow.local`,
            role: user.rol as "admin" | "contador" | "proveedor",
            proveedor_id: user.proveedor_id ? Number(user.proveedor_id) : null,
            permisos,
          };
        } catch (error) {
          console.error("Auth error:", error);
          return null;
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.role = (user as any).role;
        token.proveedor_id = (user as any).proveedor_id ?? null;
        token.userId = user.id;
        token.permisos = (user as any).permisos ?? [];
        token.empresas = await empresasDelUsuario(Number(user.id));
        token.empresaActiva = token.empresas.includes(1) ? 1 : token.empresas[0];
      }
      // Cambio de empresa (selector): se relee la lista de accesos y solo se acepta una empresa a la que el usuario puede entrar
      if (trigger === "update" && token.userId) {
        token.empresas = await empresasDelUsuario(Number(token.userId));
        const pedida = Number((session as any)?.empresaId);
        if (pedida && token.empresas.includes(pedida)) token.empresaActiva = pedida;
        else if (!token.empresas.includes(Number(token.empresaActiva))) token.empresaActiva = token.empresas[0];
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).proveedor_id = token.proveedor_id ?? null;
        (session.user as any).id = token.userId;
        (session.user as any).permisos = token.permisos ?? [];
        (session.user as any).empresas = token.empresas ?? [1];
        (session.user as any).empresaActiva = token.empresaActiva ?? 1;
      }
      return session;
    },
  },

  pages: {
    signIn: "/login",
  },

  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 horas
  },

  secret: process.env.NEXTAUTH_SECRET,
};

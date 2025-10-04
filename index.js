import { Client, RichPresence } from "discord.js-selfbot-v13";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
if (!DISCORD_TOKEN) {
  console.error("Falta DISCORD_TOKEN en las variables de entorno.");
  process.exit(1);
}

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  console.warn("API_KEY no está definida en las variables de entorno. La autenticación para /presence está deshabilitada.");
}

const client = new Client();
let lastPingTime = Date.now();
let presenceIsSet = false;

client.on("ready", async () => {
  console.log(`${client.user.username} conectado correctamente.`);

  setInterval(() => {
    const twoMinutes = 2 * 60 * 1000;
    if (presenceIsSet && Date.now() - lastPingTime > twoMinutes) {
      client.user.setPresence({ activities: [] });
      presenceIsSet = false;
      console.log("No se ha recibido ping en 2 minutos, se ha eliminado la presencia.");
    }
  }, 30 * 1000); // Comprueba cada 30 segundos
});

// ====== función para actualizar/eliminar presence ======
function setYouTubePresence(data) {
  const { details, state, timestamps, buttons } = data;

  // si el estado es "Idle", borra el presence
  if (details?.trim().toLowerCase() === "idle") {
    client.user.setPresence({ activities: [] });
    console.log("Presence eliminado (Idle detectado).");
    presenceIsSet = false;
    return;
  }

  const presence = new RichPresence(client)
    .setApplicationId("1114353098333364285")
    .setType("WATCHING")
    .setName("YouTube")
    .setDetails(details || "Sin detalles")
    .setState(state || "")
    .setStartTimestamp(timestamps?.start || Date.now())
    // imágenes fijas
    .setAssetsLargeImage("https://cdn.discordapp.com/attachments/1109505527207174214/1423864337977835651/pngwing.com.png?ex=68e1dc80&is=68e08b00&hm=11319ea359c411a6f876c277033d5808b13ec3e1ae758c3b0041df374d7b4977")
    .setAssetsLargeText(details || "YouTube")
    .setAssetsSmallImage("1423901942161346621")
    .setAssetsSmallText("Lucia_Nishimiya")
    .setPlatform("desktop");

  if (Array.isArray(buttons)) {
    for (const btn of buttons.slice(0, 2)) {
      presence.addButton(btn.label, btn.url);
    }
  }

  client.user.setPresence({ activities: [presence] });
  presenceIsSet = true;
  console.log("Presence actualizado:", details);
}

// ===== API con Hono =====
const app = new Hono();

// habilitar CORS global
app.use("*", cors());

app.get("/ping", (c) => {
  lastPingTime = Date.now();
  console.log("Ping recibido.");
  return c.json({ ok: true, message: "Ping exitoso." });
});

app.post("/presence", async (c) => {
  try {
    // Autenticación
    if (API_KEY) {
      const authHeader = c.req.header("Authorization");
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return c.json({ error: "Falta encabezado de autorización." }, 401);
      }
      const providedKey = authHeader.substring(7); // "Bearer ".length
      if (providedKey !== API_KEY) {
        console.warn("Intento de acceso no autorizado con clave:", providedKey);
        return c.json({ error: "No autorizado. Clave de API no válida." }, 401);
      }
    }

    lastPingTime = Date.now();
    const body = await c.req.json();
    console.log("Datos recibidos:", body);

    if (!body.details) {
      return c.json({ error: "Falta 'details' en el cuerpo." }, 400);
    }

    setYouTubePresence(body);

    return c.json({ ok: true, message: "Presence actualizado correctamente." });
  } catch (err) {
    console.error("Error al procesar /presence:", err);
    return c.json({ error: err.message }, 500);
  }
});

// levantar servidor
serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`API corriendo en http://localhost:${info.port}`);
  }
);

client.login(DISCORD_TOKEN);

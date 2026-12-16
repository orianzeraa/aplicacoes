import { z } from 'zod';

const EnvSchema = z.object({
  OUTPICK_RUNTIME: z.enum(['electron', 'ow-electron']).default('electron'),
  OUTPICK_GEP_MODE: z.enum(['mock', 'gep']).default('mock'),
  OUTPICK_RENDERER_URL: z.string().optional(),
  MARVEL_RIVALS_API_KEY: z.string().optional(),
});

export type AppEnvConfig = z.infer<typeof EnvSchema>;

export function loadEnvConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppEnvConfig {
  return EnvSchema.parse({
    OUTPICK_RUNTIME: rawEnv.OUTPICK_RUNTIME || undefined,
    OUTPICK_GEP_MODE: rawEnv.OUTPICK_GEP_MODE || undefined,
    OUTPICK_RENDERER_URL: rawEnv.OUTPICK_RENDERER_URL || undefined,
    MARVEL_RIVALS_API_KEY: rawEnv.MARVEL_RIVALS_API_KEY || undefined,
  });
}

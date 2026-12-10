import { z } from 'zod';

export const PinTypeSchema = z.enum([
  'winged_light',
  'regular_spirit',
  'seasonal_spirit',
  'portal',
]);
export type PinType = z.infer<typeof PinTypeSchema>;

export const CoordStatusSchema = z.enum([
  'unplaced',
  'vision_draft',
  'verified',
]);
export type CoordStatus = z.infer<typeof CoordStatusSchema>;

export const CoordsSchema = z.tuple([z.number(), z.number()]);
export type Coords = z.infer<typeof CoordsSchema>;

export const MapPinSchema = z.object({
  id: z.string().min(1),
  type: PinTypeSchema,
  subArea: z.string(),
  name: z.string().min(1),
  coords: CoordsSchema,
  coordStatus: CoordStatusSchema,
  hint: z.string(),
  season: z.string().optional(),
  emote: z.string().optional(),
  wikiUrl: z.string().optional(),
  targetMapId: z.string().optional(),
});
export type MapPin = z.infer<typeof MapPinSchema>;

export const SubMapSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  imagePath: z.string().min(1),
  dimensions: z.tuple([z.number().positive(), z.number().positive()]),
  pins: z.array(MapPinSchema),
});
export type SubMap = z.infer<typeof SubMapSchema>;

export const RealmDataSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().min(1),
  defaultMapId: z.string().min(1),
  maps: z.array(SubMapSchema).min(1),
});
export type RealmData = z.infer<typeof RealmDataSchema>;

export const ProgressStateSchema = z.object({
  version: z.literal(1).default(1),
  collectedWL: z.array(z.string()),
  unlockedSpirits: z.array(z.string()),
  updatedAt: z.string().optional(),
});
export type ProgressState = z.infer<typeof ProgressStateSchema>;

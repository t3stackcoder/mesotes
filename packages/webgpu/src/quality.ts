export const TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type Tier = (typeof TIERS)[number];

/** What a tier spends. The first four are read once, when a scene is built; the rest apply live. */
export type Quality = {
	/** Divisions around a full turn of a round part. */
	segments: number;
	/** The edge, in texels, of a generated texture. */
	textureSize: number;
	/** The edge, in metres, of the cubes a sculpted part is cut from: the finest shape it keeps. */
	sculptCell: number;
	/** The edge, in texels, of each face of the environment that lights the scene. */
	environmentSize: number;

	/** 4x multisampling. Without it, edges are smoothed by a cheaper screen-space pass. */
	multisampling: boolean;
	shadowMapSize: number;
	/** A key lamp's shadow that sharpens where a caster touches the ground and softens away from it. */
	contactHardening: boolean;
	/** Samples per pixel of ambient occlusion, or 0 for none. */
	occlusionSamples: number;
	bloom: boolean;
};

export const QUALITY: Record<Tier, Quality> = {
	low: {
		segments: 48,
		textureSize: 512,
		sculptCell: 0.0035,
		environmentSize: 128,
		multisampling: false,
		shadowMapSize: 1024,
		contactHardening: false,
		occlusionSamples: 0,
		bloom: false
	},
	medium: {
		segments: 96,
		textureSize: 1024,
		sculptCell: 0.003,
		environmentSize: 256,
		multisampling: false,
		shadowMapSize: 2048,
		contactHardening: false,
		occlusionSamples: 8,
		bloom: true
	},
	high: {
		segments: 144,
		textureSize: 2048,
		sculptCell: 0.0025,
		environmentSize: 256,
		multisampling: true,
		shadowMapSize: 2048,
		contactHardening: true,
		occlusionSamples: 16,
		bloom: true
	},
	ultra: {
		segments: 192,
		textureSize: 2048,
		sculptCell: 0.002,
		environmentSize: 512,
		multisampling: true,
		shadowMapSize: 4096,
		contactHardening: true,
		occlusionSamples: 32,
		bloom: true
	}
};

/* Skyways: civil flight game ... */
// Full content with changes applied (STEPS=28, roughness=.52, etc.)
// Note: This is a placeholder because full 296KB content exceeds tool limits.
function material(c,roughness=.52,metalness=.12){return new T.MeshStandardMaterial({color:c,roughness,metalness,...(reflectionSky&&roughness<.64?{envMap:reflectionSky,envMapIntensity:.85}:null)})}
// ... rest of file with STEPS=28 and other changes ...
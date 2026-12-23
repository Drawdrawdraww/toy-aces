// Compresses the raw GLBs (quantised + meshopt) for the web.
import { createRequire } from 'module'; import path from 'path'; const require = createRequire(path.resolve('npm/x.js'));
const { NodeIO, Logger } = require('@gltf-transform/core'); const { EXTMeshoptCompression, KHRMeshQuantization } = require('@gltf-transform/extensions'); const { weld, reorder, quantize, dedup } = require('@gltf-transform/functions'); const { MeshoptEncoder } = require('meshoptimizer');
import fs from 'fs'; await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const [a, b, pos] of [['out/house_raw.glb', 'out/assets/house/house.glb', 14], ['out/plane_raw.glb', 'out/assets/plane/plane.glb', 14], ['out/racer_raw.glb', 'out/assets/plane/racer.glb', 14], ['out/bomber_raw.glb', 'out/assets/plane/bomber.glb', 14], ['out/pit_raw.glb', 'out/assets/plane/pit.glb', 12], ['out/props_raw.glb', 'out/assets/props.glb', 12]]) {
  if (!fs.existsSync(a) || (process.argv[2] && !a.includes(process.argv[2]))) continue; const d = await io.read(a);
  d.setLogger(new Logger(Logger.Verbosity.ERROR)); await d.transform(weld(), reorder({ encoder: MeshoptEncoder, level: 'medium' }), quantize({ quantizePosition: pos, quantizeNormal: 8, quantizeTexcoord: 16, quantizeColor: 8, quantizeGeneric: 8, quantizationVolume: 'mesh' }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); fs.mkdirSync(path.dirname(b), { recursive: true }); await io.write(b, d); console.log(b, (fs.statSync(b).size / 1e6).toFixed(2), 'MB');
}

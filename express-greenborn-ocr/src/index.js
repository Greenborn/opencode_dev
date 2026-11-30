export { createOcrRouter } from './router.js'
export { detectarCaracteres, parseNamesYaml, parseOnnxNames, buildNameMap } from './detect.js'
export { cargarModelo, readOnnxMetadata } from './onnx.js'
export { preprocess, postprocess, nms, pyRound } from './pre-post.js'

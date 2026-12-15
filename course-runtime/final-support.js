// Startup helpers for the maintained final renderer. The Pages build places
// these beside the original shaders and scene; the archival file stays intact.

function compileShader(gl, vertexSource, fragmentSource) {
  function compile(type, source, stage) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Cannot allocate the ' + stage + ' shader.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const details = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('The ' + stage + ' shader failed to compile: ' + details);
  }

  let vertex, fragment, linked;
  try {
    vertex = compile(gl.VERTEX_SHADER, vertexSource, 'vertex');
    fragment = compile(gl.FRAGMENT_SHADER, fragmentSource, 'fragment');
    linked = gl.createProgram();
    if (!linked) throw new Error('Cannot allocate the shader program.');
    gl.attachShader(linked, vertex);
    gl.attachShader(linked, fragment);
    gl.linkProgram(linked);
    if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) {
      throw new Error('The shader program failed to link: ' + gl.getProgramInfoLog(linked));
    }
    gl.detachShader(linked, vertex);
    gl.detachShader(linked, fragment);
    return linked;
  } catch (error) {
    if (linked) gl.deleteProgram(linked);
    throw error;
  } finally {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
}

async function loadOriginalModel(url, { needsTexture = false, needsTangents = false } = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Cannot load ' + url + ' (HTTP ' + response.status + ').');

  const { geometries } = parseOBJ(await response.text());
  if (!geometries.length) throw new Error('The model ' + url + ' contains no usable geometry.');
  return geometries.map(({ data: { position, normal, texcoord } }) => {
    // Some groups of the solid-color plane intentionally have no UVs.
    const incompleteUVs = (texcoord || needsTexture || needsTangents) &&
      texcoord?.length * 3 !== position?.length * 2;
    if (!position?.length || normal?.length !== position.length || incompleteUVs) {
      throw new Error('The model ' + url + ' has incomplete vertex attributes.');
    }
    if (!needsTangents) return initVertexBufferForLaterUse(gl, position, normal, texcoord);
    const { tagents, bitagents, crossTexCoords } = calculateTangentSpace(position, texcoord);
    return initVertexBufferForLaterUse(gl, position, normal, texcoord, tagents, bitagents, crossTexCoords);
  });
}

function initCubeTexture(posXName, negXName, posYName, negYName, posZName, negZName, width, height) {
  const texture = gl.createTexture();
  if (!texture) throw new Error('Cannot allocate the skybox texture.');
  const faces = [
    [gl.TEXTURE_CUBE_MAP_POSITIVE_X, posXName],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_X, negXName],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Y, posYName],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, negYName],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Z, posZName],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, negZName],
  ];
  const cube = gl.TEXTURE_CUBE_MAP;
  let loaded = 0;
  let faceSize;
  gl.bindTexture(cube, texture);
  for (const [target, file] of faces) {
    gl.texImage2D(target, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const image = new Image();
    image.onload = () => {
      const size = image.naturalWidth;
      if (!size || size !== image.naturalHeight || (faceSize !== undefined && size !== faceSize)) {
        console.warn('Skybox face has incompatible dimensions:', file);
        return;
      }
      faceSize = size;
      gl.bindTexture(cube, texture);
      gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      // Real 1500px faces replace the 512px placeholders in load order. A
      // mixed-size cube is incomplete until the last image has been uploaded.
      if (++loaded === faces.length) gl.generateMipmap(cube);
    };
    image.onerror = () => console.warn('Could not load skybox face:', file);
    image.src = file;
  }
  gl.generateMipmap(cube);
  gl.texParameteri(cube, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}

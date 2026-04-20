/**
 * Process ADPCM data from a WAV file into Playdate PDA block layout.
 * @param {ArrayBuffer} inputBuffer - The input ADPCM data buffer
 * @param {number} blockSize - Size of each ADPCM block
 * @param {boolean} stereo - Whether the source block is stereo ADPCM
 * @returns {Buffer} Processed output buffer
 */
export function processADPCM(inputBuffer, blockSize, stereo) {
  const inputBytes = new Uint8Array(inputBuffer);
  const inputView = new DataView(
    inputBytes.buffer,
    inputBytes.byteOffset,
    inputBytes.byteLength
  );

  // PDA output is the input payload plus a 2-byte block size prefix.
  const outputBuffer = new ArrayBuffer(inputBytes.byteLength + 2);
  const outputView = new DataView(outputBuffer);
  let outputPos = 0;

  outputView.setInt16(outputPos, blockSize, true);
  outputPos += 2;

  let inputPos = 0;
  const inputLength = inputBytes.byteLength;

  while (inputPos < inputLength) {
    const blockEnd = Math.min(inputLength, inputPos + blockSize);

    ({ inputPos, outputPos } = copyChannelHeader({
      inputView,
      inputPos,
      outputView,
      outputPos,
    }));

    if (stereo) {
      ({ inputPos, outputPos } = copyChannelHeader({
        inputView,
        inputPos,
        outputView,
        outputPos,
      }));
    }

    if (stereo) {
      while (inputPos < blockEnd) {
        const remaining = blockEnd - inputPos;
        if (remaining < 8) {
          throw new Error("Malformed stereo ADPCM block");
        }

        for (let i = 0; i < 4; i++) {
          const leftByte = inputView.getUint8(inputPos + i);
          const rightByte = inputView.getUint8(inputPos + 4 + i);

          outputView.setUint8(
            outputPos++,
            ((leftByte & 0x0f) << 4) | (rightByte & 0x0f)
          );
          outputView.setUint8(
            outputPos++,
            (leftByte & 0xf0) | ((rightByte & 0xf0) >> 4)
          );
        }

        inputPos += 8;
      }
    } else {
      while (inputPos < blockEnd) {
        const byte = inputView.getUint8(inputPos++);
        outputView.setUint8(
          outputPos++,
          ((byte & 0x0f) << 4) | ((byte & 0xf0) >> 4)
        );
      }
    }
  }

  return Buffer.from(outputBuffer.slice(0, outputPos));
}

function copyChannelHeader({ inputView, inputPos, outputView, outputPos }) {
  const stateInfo = inputView.getInt32(inputPos, true);
  const index = (stateInfo >>> 16) & 0xffff;
  if (index > 88) {
    throw new Error("Bad ADPCM data (idx > 88)");
  }

  outputView.setInt32(outputPos, stateInfo, true);
  return {
    inputPos: inputPos + 4,
    outputPos: outputPos + 4,
  };
}

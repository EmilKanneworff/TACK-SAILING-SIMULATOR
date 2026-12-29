'use strict';

const { createSimulation } = require('../assets/simulation/node');

module.exports = require('../assets/simulation/live-room')(
  createSimulation(),require('../assets/settings'),require('../assets/course-editor-model')
);

// The wind over the land is computed on its first use, seconds of work on a
// slow machine. The server does it before it listens, so that the first start
// does not hold up every room on the process.
module.exports.warm = () => {
  const { RoomSimulation,neutral,roomWeather }=module.exports;
  const player={ id:'warm',boat:'laser',slot:0,control:neutral() };
  new RoomSimulation(roomWeather()).start(new Map([[player.id,player]]));
};

const parseISODurationToSeconds = (iso) => {
  const regex =
    /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;

  const matches = iso.match(regex);

  const hours = parseInt(matches?.[1] || 0);
  const minutes = parseInt(matches?.[2] || 0);
  const seconds = parseInt(matches?.[3] || 0);

  return hours * 3600 + minutes * 60 + seconds;
};

module.exports = { parseISODurationToSeconds };

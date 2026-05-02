const UserContentInteraction = require("../../models/UserContentInteraction");

const getGlobalStats = async () => {

  const totalInteractions = await UserContentInteraction.countDocuments();

  const passed = await UserContentInteraction.countDocuments({
    result: "PASSED"
  });

  const overallPassRate =
    totalInteractions > 0 ? passed / totalInteractions : 0;

  return {
    totalInteractions,
    overallPassRate
  };
};

module.exports = {
  getGlobalStats
};

export type PlanningResult = {
  success: boolean;
  conflicts: string[];
};

export function generateInitialSchedule(): PlanningResult {
  return {
    success: false,
    conflicts: ["Planning Engine nie został jeszcze zaimplementowany."],
  };
}

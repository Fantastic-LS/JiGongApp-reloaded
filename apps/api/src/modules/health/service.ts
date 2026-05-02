import { healthRepository } from "./repository.js";

export const healthService = {
  async getHealth() {
    return healthRepository.getHealth();
  }
};

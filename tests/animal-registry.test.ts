import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface AnimalRecord {
  owner: string;
  registrationTimestamp: number;
  birthDate: number;
  breed: string;
  species: string;
  gender: string;
  initialWeight: number;
  currentStatus: string;
  location: string;
  metadata: string;
  tags: string[];
  lastUpdated: number;
}

interface OwnershipHistoryRecord {
  owner: string;
  transferTimestamp: number;
  transferReason: string;
}

interface AdminRecord {
  role: string;
  addedAt: number;
  permissions: string[];
}

interface ContractState {
  animalRegistry: Map<string, AnimalRecord>; // animal-id (string for simplicity) -> AnimalRecord
  animalOwnershipHistory: Map<string, OwnershipHistoryRecord>; // `${animal-id}_${sequence}` -> OwnershipHistoryRecord
  animalAdmins: Map<string, AdminRecord>; // `${animal-id}_${admin}` -> AdminRecord
  contractPaused: boolean;
  contractAdmin: string;
  totalAnimals: number;
  ownershipSequenceCounter: Map<string, number>; // animal-id -> sequence
}

// Mock contract implementation
class AnimalRegistryMock {
  private state: ContractState = {
    animalRegistry: new Map(),
    animalOwnershipHistory: new Map(),
    animalAdmins: new Map(),
    contractPaused: false,
    contractAdmin: "deployer",
    totalAnimals: 0,
    ownershipSequenceCounter: new Map(),
  };

  private ERR_ALREADY_REGISTERED = 100;
  private ERR_UNAUTHORIZED = 101;
  private ERR_INVALID_ANIMAL_ID = 102;
  private ERR_INVALID_BREED = 103;
  private ERR_INVALID_GENDER = 104;
  private ERR_INVALID_BIRTH_DATE = 105;
  private ERR_INVALID_WEIGHT = 106;
  private ERR_INVALID_SPECIES = 107;
  private ERR_INVALID_LOCATION = 108;
  private ERR_ANIMAL_NOT_FOUND = 109;
  private ERR_PAUSED = 110;
  private ERR_INVALID_STATUS = 111;
  private ERR_METADATA_TOO_LONG = 112;

  private MAX_BREED_LEN = 50;
  private MAX_SPECIES_LEN = 50;
  private MAX_LOCATION_LEN = 100;
  private MAX_METADATA_LEN = 500;
  private MAX_TAGS = 10;
  private MAX_TAG_LEN = 20;

  private GENDER_MALE = "male";
  private GENDER_FEMALE = "female";
  private GENDER_OTHER = "other";

  private STATUS_ACTIVE = "active";
  private STATUS_DECEASED = "deceased";
  private STATUS_SOLD = "sold";
  private STATUS_RETIRED = "retired";

  private currentBlockHeight = 1000; // Mock block height

  // Helper to simulate block height increase
  private incrementBlockHeight() {
    this.currentBlockHeight += 1;
  }

  private validateAnimalId(id: string): boolean {
    return id.length > 0 && id.length <= 32;
  }

  private validateBreed(breed: string): boolean {
    return breed.length > 0 && breed.length <= this.MAX_BREED_LEN;
  }

  private validateSpecies(species: string): boolean {
    return species.length > 0 && species.length <= this.MAX_SPECIES_LEN;
  }

  private validateGender(gender: string): boolean {
    return [this.GENDER_MALE, this.GENDER_FEMALE, this.GENDER_OTHER].includes(gender);
  }

  private validateBirthDate(date: number): boolean {
    return date < this.currentBlockHeight;
  }

  private validateWeight(weight: number): boolean {
    return weight > 0;
  }

  private validateLocation(location: string): boolean {
    return location.length <= this.MAX_LOCATION_LEN;
  }

  private validateMetadata(metadata: string): boolean {
    return metadata.length <= this.MAX_METADATA_LEN;
  }

  private validateTags(tags: string[]): boolean {
    return tags.length <= this.MAX_TAGS && tags.every(tag => tag.length <= this.MAX_TAG_LEN);
  }

  private validateStatus(status: string): boolean {
    return [this.STATUS_ACTIVE, this.STATUS_DECEASED, this.STATUS_SOLD, this.STATUS_RETIRED].includes(status);
  }

  private incrementOwnershipSequence(animalId: string): number {
    const currentSeq = this.state.ownershipSequenceCounter.get(animalId) ?? 0;
    const newSeq = currentSeq + 1;
    this.state.ownershipSequenceCounter.set(animalId, newSeq);
    return newSeq;
  }

  registerAnimal(
    caller: string,
    animalId: string,
    breed: string,
    species: string,
    gender: string,
    birthDate: number,
    initialWeight: number,
    location: string,
    metadata: string,
    tags: string[]
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (!this.validateAnimalId(animalId)) {
      return { ok: false, value: this.ERR_INVALID_ANIMAL_ID };
    }
    if (!this.validateBreed(breed)) {
      return { ok: false, value: this.ERR_INVALID_BREED };
    }
    if (!this.validateSpecies(species)) {
      return { ok: false, value: this.ERR_INVALID_SPECIES };
    }
    if (!this.validateGender(gender)) {
      return { ok: false, value: this.ERR_INVALID_GENDER };
    }
    if (!this.validateBirthDate(birthDate)) {
      return { ok: false, value: this.ERR_INVALID_BIRTH_DATE };
    }
    if (!this.validateWeight(initialWeight)) {
      return { ok: false, value: this.ERR_INVALID_WEIGHT };
    }
    if (!this.validateLocation(location)) {
      return { ok: false, value: this.ERR_INVALID_LOCATION };
    }
    if (!this.validateMetadata(metadata)) {
      return { ok: false, value: this.ERR_METADATA_TOO_LONG };
    }
    if (!this.validateTags(tags)) {
      return { ok: false, value: this.ERR_INVALID_STATUS }; // Reusing for tags
    }
    if (this.state.animalRegistry.has(animalId)) {
      return { ok: false, value: this.ERR_ALREADY_REGISTERED };
    }

    const timestamp = this.currentBlockHeight;
    this.state.animalRegistry.set(animalId, {
      owner: caller,
      registrationTimestamp: timestamp,
      birthDate,
      breed,
      species,
      gender,
      initialWeight,
      currentStatus: this.STATUS_ACTIVE,
      location,
      metadata,
      tags,
      lastUpdated: timestamp,
    });

    const sequence = this.incrementOwnershipSequence(animalId);
    this.state.animalOwnershipHistory.set(`${animalId}_${sequence}`, {
      owner: caller,
      transferTimestamp: timestamp,
      transferReason: "initial-registration",
    });

    this.state.totalAnimals += 1;
    this.incrementBlockHeight(); // Simulate time passing
    return { ok: true, value: true };
  }

  updateAnimalStatus(
    caller: string,
    animalId: string,
    newStatus: string,
    reason: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.state.animalRegistry.get(animalId);
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (!this.validateStatus(newStatus)) {
      return { ok: false, value: this.ERR_INVALID_STATUS };
    }

    const updatedAnimal = { ...animal, currentStatus: newStatus, lastUpdated: this.currentBlockHeight };
    this.state.animalRegistry.set(animalId, updatedAnimal);
    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  updateAnimalLocation(
    caller: string,
    animalId: string,
    newLocation: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.state.animalRegistry.get(animalId);
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (!this.validateLocation(newLocation)) {
      return { ok: false, value: this.ERR_INVALID_LOCATION };
    }

    const updatedAnimal = { ...animal, location: newLocation, lastUpdated: this.currentBlockHeight };
    this.state.animalRegistry.set(animalId, updatedAnimal);
    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  transferOwnership(
    caller: string,
    animalId: string,
    newOwner: string,
    reason: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.state.animalRegistry.get(animalId);
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }

    const timestamp = this.currentBlockHeight;
    const updatedAnimal = { ...animal, owner: newOwner, lastUpdated: timestamp };
    this.state.animalRegistry.set(animalId, updatedAnimal);

    const sequence = this.incrementOwnershipSequence(animalId);
    this.state.animalOwnershipHistory.set(`${animalId}_${sequence}`, {
      owner: newOwner,
      transferTimestamp: timestamp,
      transferReason: reason,
    });

    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  addAdmin(
    caller: string,
    animalId: string,
    admin: string,
    role: string,
    permissions: string[]
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.state.animalRegistry.get(animalId);
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (this.state.animalAdmins.has(`${animalId}_${admin}`)) {
      return { ok: false, value: this.ERR_ALREADY_REGISTERED };
    }

    this.state.animalAdmins.set(`${animalId}_${admin}`, {
      role,
      addedAt: this.currentBlockHeight,
      permissions,
    });
    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  removeAdmin(
    caller: string,
    animalId: string,
    admin: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.state.animalRegistry.get(animalId);
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }

    this.state.animalAdmins.delete(`${animalId}_${admin}`);
    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.contractAdmin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.contractPaused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.contractAdmin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.contractPaused = false;
    return { ok: true, value: true };
  }

  setAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (caller !== this.state.contractAdmin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.contractAdmin = newAdmin;
    return { ok: true, value: true };
  }

  getAnimalDetails(animalId: string): ClarityResponse<AnimalRecord | null> {
    return { ok: true, value: this.state.animalRegistry.get(animalId) ?? null };
  }

  getOwnershipHistory(animalId: string, sequence: number): ClarityResponse<OwnershipHistoryRecord | null> {
    return { ok: true, value: this.state.animalOwnershipHistory.get(`${animalId}_${sequence}`) ?? null };
  }

  getAdminDetails(animalId: string, admin: string): ClarityResponse<AdminRecord | null> {
    return { ok: true, value: this.state.animalAdmins.get(`${animalId}_${admin}`) ?? null };
  }

  getTotalAnimals(): ClarityResponse<number> {
    return { ok: true, value: this.state.totalAnimals };
  }

  isPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.contractPaused };
  }

  getContractAdmin(): ClarityResponse<string> {
    return { ok: true, value: this.state.contractAdmin };
  }

  getOwnershipSequence(animalId: string): ClarityResponse<number> {
    return { ok: true, value: this.state.ownershipSequenceCounter.get(animalId) ?? 0 };
  }

  verifyOwner(animalId: string, owner: string): ClarityResponse<boolean> {
    const animal = this.state.animalRegistry.get(animalId);
    return { ok: true, value: !!animal && animal.owner === owner };
  }

  hasPermission(animalId: string, admin: string, permission: string): ClarityResponse<boolean> {
    const adminInfo = this.state.animalAdmins.get(`${animalId}_${admin}`);
    return { ok: true, value: !!adminInfo && adminInfo.permissions.includes(permission) };
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  farmer1: "farmer_1",
  farmer2: "farmer_2",
  vet: "vet_1",
};

describe("AnimalRegistry Contract", () => {
  let contract: AnimalRegistryMock;

  beforeEach(() => {
    contract = new AnimalRegistryMock();
    vi.resetAllMocks();
  });

  it("should allow farmer to register a new animal", () => {
    const result = contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900, // birth date < block height (1000)
      50000, // weight in grams
      "Farm A",
      "Healthy calf",
      ["dairy", "organic"]
    );
    expect(result).toEqual({ ok: true, value: true });

    const details = contract.getAnimalDetails("animal123");
    expect(details).toEqual({
      ok: true,
      value: expect.objectContaining({
        owner: accounts.farmer1,
        breed: "Holstein",
        species: "cattle",
        gender: "female",
        currentStatus: "active",
      }),
    });

    const total = contract.getTotalAnimals();
    expect(total).toEqual({ ok: true, value: 1 });
  });

  it("should prevent registration with invalid data", () => {
    const invalidId = contract.registerAnimal(
      accounts.farmer1,
      "", // invalid id
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );
    expect(invalidId).toEqual({ ok: false, value: 102 });

    const invalidBreed = contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "", // invalid breed
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );
    expect(invalidBreed).toEqual({ ok: false, value: 103 });
  });

  it("should prevent duplicate registration", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const duplicate = contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );
    expect(duplicate).toEqual({ ok: false, value: 100 });
  });

  it("should allow owner to update status", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const update = contract.updateAnimalStatus(accounts.farmer1, "animal123", "sold", "Sold to market");
    expect(update).toEqual({ ok: true, value: true });

    const details = contract.getAnimalDetails("animal123");
    expect(details.value?.currentStatus).toBe("sold");
  });

  it("should prevent non-owner from updating status", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const update = contract.updateAnimalStatus(accounts.farmer2, "animal123", "sold", "Unauthorized");
    expect(update).toEqual({ ok: false, value: 101 });
  });

  it("should allow owner to transfer ownership and record history", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const transfer = contract.transferOwnership(accounts.farmer1, "animal123", accounts.farmer2, "Sale");
    expect(transfer).toEqual({ ok: true, value: true });

    const details = contract.getAnimalDetails("animal123");
    expect(details.value?.owner).toBe(accounts.farmer2);

    const history1 = contract.getOwnershipHistory("animal123", 1);
    expect(history1.value?.owner).toBe(accounts.farmer1);

    const history2 = contract.getOwnershipHistory("animal123", 2);
    expect(history2.value?.owner).toBe(accounts.farmer2);

    const sequence = contract.getOwnershipSequence("animal123");
    expect(sequence).toEqual({ ok: true, value: 2 });
  });

  it("should allow owner to add and remove admin", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const add = contract.addAdmin(accounts.farmer1, "animal123", accounts.vet, "vet", ["update-health", "view-records"]);
    expect(add).toEqual({ ok: true, value: true });

    const adminDetails = contract.getAdminDetails("animal123", accounts.vet);
    expect(adminDetails).toEqual({
      ok: true,
      value: expect.objectContaining({ role: "vet" }),
    });

    const hasPerm = contract.hasPermission("animal123", accounts.vet, "update-health");
    expect(hasPerm).toEqual({ ok: true, value: true });

    const remove = contract.removeAdmin(accounts.farmer1, "animal123", accounts.vet);
    expect(remove).toEqual({ ok: true, value: true });

    const afterRemove = contract.getAdminDetails("animal123", accounts.vet);
    expect(afterRemove).toEqual({ ok: true, value: null });
  });

  it("should pause and unpause contract", () => {
    const pause = contract.pauseContract(accounts.deployer);
    expect(pause).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: true });

    const registerDuringPause = contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );
    expect(registerDuringPause).toEqual({ ok: false, value: 110 });

    const unpause = contract.unpauseContract(accounts.deployer);
    expect(unpause).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: false });
  });

  it("should prevent non-admin from pausing", () => {
    const pause = contract.pauseContract(accounts.farmer1);
    expect(pause).toEqual({ ok: false, value: 101 });
  });

  it("should allow admin to change admin", () => {
    const setAdmin = contract.setAdmin(accounts.deployer, accounts.farmer1);
    expect(setAdmin).toEqual({ ok: true, value: true });
    expect(contract.getContractAdmin()).toEqual({ ok: true, value: accounts.farmer1 });
  });

  it("should verify owner correctly", () => {
    contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      "Healthy",
      ["dairy"]
    );

    const verify = contract.verifyOwner("animal123", accounts.farmer1);
    expect(verify).toEqual({ ok: true, value: true });

    const verifyWrong = contract.verifyOwner("animal123", accounts.farmer2);
    expect(verifyWrong).toEqual({ ok: true, value: false });
  });

  it("should handle metadata length validation", () => {
    const longMetadata = "a".repeat(501);
    const result = contract.registerAnimal(
      accounts.farmer1,
      "animal123",
      "Holstein",
      "cattle",
      "female",
      900,
      50000,
      "Farm A",
      longMetadata,
      ["dairy"]
    );
    expect(result).toEqual({ ok: false, value: 112 });
  });
});
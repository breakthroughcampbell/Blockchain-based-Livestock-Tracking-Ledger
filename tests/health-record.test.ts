import { describe, expect, it, vi, beforeEach } from "vitest";

// Mock AnimalRegistry contract to simulate interactions
class AnimalRegistryMock {
  private animals: Map<string, { owner: string; [key: string]: any }> = new Map();
  private admins: Map<string, { permissions: string[] }> = new Map();

  addAnimal(animalId: string, owner: string) {
    this.animals.set(animalId, { owner });
  }

  getAnimalDetails(animalId: string): { ok: boolean; value: { owner: string } | null } {
    const animal = this.animals.get(animalId);
    return { ok: true, value: animal ?? null };
  }

  hasPermission(animalId: string, caller: string, permission: string): { ok: boolean; value: boolean } {
    const admin = this.admins.get(`${animalId}_${caller}`);
    return { ok: true, value: !!admin && admin.permissions.includes(permission) };
  }

  addAdmin(animalId: string, admin: string, permissions: string[]) {
    this.admins.set(`${animalId}_${admin}`, { permissions });
  }
}

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface HealthRecord {
  vet: string;
  recordType: string;
  timestamp: number;
  diagnosis: string;
  treatment: string;
  symptoms: string;
  status: string;
  metadata: string;
  lastUpdated: number;
}

interface ContractState {
  healthRecords: Map<string, HealthRecord>; // `${animalId}_${recordId}` -> HealthRecord
  recordCounter: Map<string, number>; // animalId -> count
  contractPaused: boolean;
  contractAdmin: string;
}

// Mock contract implementation
class HealthRecordMock {
  private state: ContractState = {
    healthRecords: new Map(),
    recordCounter: new Map(),
    contractPaused: false,
    contractAdmin: "deployer",
  };
  private animalRegistry: AnimalRegistryMock;

  private ERR_UNAUTHORIZED = 200;
  private ERR_ANIMAL_NOT_FOUND = 201;
  private ERR_INVALID_ANIMAL_ID = 202;
  private ERR_INVALID_RECORD_TYPE = 203;
  private ERR_INVALID_DIAGNOSIS = 204;
  private ERR_INVALID_TREATMENT = 205;
  private ERR_INVALID_SYMPTOMS = 206;
  private ERR_INVALID_TIMESTAMP = 207;
  private ERR_PAUSED = 208;
  private ERR_INVALID_METADATA = 209;
  private ERR_RECORD_NOT_FOUND = 210;
  private ERR_INVALID_STATUS = 211;

  private MAX_DIAGNOSIS_LEN = 100;
  private MAX_TREATMENT_LEN = 200;
  private MAX_SYMPTOMS_LEN = 200;
  private MAX_METADATA_LEN = 500;
  private MAX_RECORD_TYPE_LEN = 20;

  private RECORD_TYPE_CHECKUP = "checkup";
  private RECORD_TYPE_TREATMENT = "treatment";
  private RECORD_TYPE_DIAGNOSIS = "diagnosis";
  private STATUS_PENDING = "pending";
  private STATUS_CONFIRMED = "confirmed";
  private STATUS_REJECTED = "rejected";

  private currentBlockHeight = 1000;

  constructor() {
    this.animalRegistry = new AnimalRegistryMock();
  }

  // Helper to simulate block height increase
  private incrementBlockHeight() {
    this.currentBlockHeight += 1;
  }

  private validateAnimalId(id: string): boolean {
    return id.length > 0 && id.length <= 32;
  }

  private validateRecordType(recordType: string): boolean {
    return [this.RECORD_TYPE_CHECKUP, this.RECORD_TYPE_TREATMENT, this.RECORD_TYPE_DIAGNOSIS].includes(recordType);
  }

  private validateDiagnosis(diagnosis: string): boolean {
    return diagnosis.length <= this.MAX_DIAGNOSIS_LEN;
  }

  private validateTreatment(treatment: string): boolean {
    return treatment.length <= this.MAX_TREATMENT_LEN;
  }

  private validateSymptoms(symptoms: string): boolean {
    return symptoms.length <= this.MAX_SYMPTOMS_LEN;
  }

  private validateMetadata(metadata: string): boolean {
    return metadata.length <= this.MAX_METADATA_LEN;
  }

  private validateStatus(status: string): boolean {
    return [this.STATUS_PENDING, this.STATUS_CONFIRMED, this.STATUS_REJECTED].includes(status);
  }

  private incrementRecordCounter(animalId: string): number {
    const currentCount = this.state.recordCounter.get(animalId) ?? 0;
    const newCount = currentCount + 1;
    this.state.recordCounter.set(animalId, newCount);
    return newCount;
  }

  private isAuthorized(animalId: string, caller: string): boolean {
    const animal = this.animalRegistry.getAnimalDetails(animalId).value;
    if (!animal) return false;
    return animal.owner === caller || this.animalRegistry.hasPermission(animalId, caller, "update-health").value;
  }

  addHealthRecord(
    caller: string,
    animalId: string,
    recordType: string,
    diagnosis: string,
    treatment: string,
    symptoms: string,
    metadata: string
  ): ClarityResponse<number> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.animalRegistry.getAnimalDetails(animalId).value;
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    if (!this.validateAnimalId(animalId)) {
      return { ok: false, value: this.ERR_INVALID_ANIMAL_ID };
    }
    if (!this.validateRecordType(recordType)) {
      return { ok: false, value: this.ERR_INVALID_RECORD_TYPE };
    }
    if (!this.validateDiagnosis(diagnosis)) {
      return { ok: false, value: this.ERR_INVALID_DIAGNOSIS };
    }
    if (!this.validateTreatment(treatment)) {
      return { ok: false, value: this.ERR_INVALID_TREATMENT };
    }
    if (!this.validateSymptoms(symptoms)) {
      return { ok: false, value: this.ERR_INVALID_SYMPTOMS };
    }
    if (!this.validateMetadata(metadata)) {
      return { ok: false, value: this.ERR_INVALID_METADATA };
    }
    if (!this.isAuthorized(animalId, caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }

    const recordId = this.incrementRecordCounter(animalId);
    const timestamp = this.currentBlockHeight;
    this.state.healthRecords.set(`${animalId}_${recordId}`, {
      vet: caller,
      recordType,
      timestamp,
      diagnosis,
      treatment,
      symptoms,
      status: this.STATUS_PENDING,
      metadata,
      lastUpdated: timestamp,
    });
    this.incrementBlockHeight();
    return { ok: true, value: recordId };
  }

  updateHealthRecordStatus(
    caller: string,
    animalId: string,
    recordId: number,
    newStatus: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.animalRegistry.getAnimalDetails(animalId).value;
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    const record = this.state.healthRecords.get(`${animalId}_${recordId}`);
    if (!record) {
      return { ok: false, value: this.ERR_RECORD_NOT_FOUND };
    }
    if (!this.validateStatus(newStatus)) {
      return { ok: false, value: this.ERR_INVALID_STATUS };
    }
    if (animal.owner !== caller) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }

    this.state.healthRecords.set(`${animalId}_${recordId}`, {
      ...record,
      status: newStatus,
      lastUpdated: this.currentBlockHeight,
    });
    this.incrementBlockHeight();
    return { ok: true, value: true };
  }

  updateHealthRecord(
    caller: string,
    animalId: string,
    recordId: number,
    diagnosis: string,
    treatment: string,
    symptoms: string,
    metadata: string
  ): ClarityResponse<boolean> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const animal = this.animalRegistry.getAnimalDetails(animalId).value;
    if (!animal) {
      return { ok: false, value: this.ERR_ANIMAL_NOT_FOUND };
    }
    const record = this.state.healthRecords.get(`${animalId}_${recordId}`);
    if (!record) {
      return { ok: false, value: this.ERR_RECORD_NOT_FOUND };
    }
    if (!this.validateDiagnosis(diagnosis)) {
      return { ok: false, value: this.ERR_INVALID_DIAGNOSIS };
    }
    if (!this.validateTreatment(treatment)) {
      return { ok: false, value: this.ERR_INVALID_TREATMENT };
    }
    if (!this.validateSymptoms(symptoms)) {
      return { ok: false, value: this.ERR_INVALID_SYMPTOMS };
    }
    if (!this.validateMetadata(metadata)) {
      return { ok: false, value: this.ERR_INVALID_METADATA };
    }
    if (!this.isAuthorized(animalId, caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }

    this.state.healthRecords.set(`${animalId}_${recordId}`, {
      ...record,
      diagnosis,
      treatment,
      symptoms,
      metadata,
      lastUpdated: this.currentBlockHeight,
    });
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

  getHealthRecord(animalId: string, recordId: number): ClarityResponse<HealthRecord | null> {
    return { ok: true, value: this.state.healthRecords.get(`${animalId}_${recordId}`) ?? null };
  }

  getRecordCount(animalId: string): ClarityResponse<number> {
    return { ok: true, value: this.state.recordCounter.get(animalId) ?? 0 };
  }

  isPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.contractPaused };
  }

  getContractAdmin(): ClarityResponse<string> {
    return { ok: true, value: this.state.contractAdmin };
  }

  verifyRecordCreator(animalId: string, recordId: number, creator: string): ClarityResponse<boolean> {
    const record = this.state.healthRecords.get(`${animalId}_${recordId}`);
    return { ok: true, value: !!record && record.vet === creator };
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  farmer: "farmer_1",
  vet: "vet_1",
  unauthorized: "unauthorized_1",
};

describe("HealthRecord Contract", () => {
  let contract: HealthRecordMock;

  beforeEach(() => {
    contract = new HealthRecordMock();
    vi.resetAllMocks();
    // Setup animal in mock registry
    contract.animalRegistry.addAnimal("animal123", accounts.farmer);
    contract.animalRegistry.addAdmin("animal123", accounts.vet, ["update-health"]);
  });

  it("should allow authorized vet to add health record", () => {
    const result = contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );
    expect(result).toEqual({ ok: true, value: 1 });

    const record = contract.getHealthRecord("animal123", 1);
    expect(record).toEqual({
      ok: true,
      value: expect.objectContaining({
        vet: accounts.vet,
        recordType: "checkup",
        diagnosis: "Healthy",
        status: "pending",
      }),
    });

    const count = contract.getRecordCount("animal123");
    expect(count).toEqual({ ok: true, value: 1 });
  });

  it("should allow owner to add health record", () => {
    const result = contract.addHealthRecord(
      accounts.farmer,
      "animal123",
      "diagnosis",
      "Avian flu suspected",
      "Antiviral",
      "Fever, lethargy",
      "Lab test pending"
    );
    expect(result).toEqual({ ok: true, value: 1 });

    const record = contract.getHealthRecord("animal123", 1);
    expect(record).toEqual({
      ok: true,
      value: expect.objectContaining({
        vet: accounts.farmer,
        recordType: "diagnosis",
        diagnosis: "Avian flu suspected",
      }),
    });
  });

  it("should prevent unauthorized user from adding record", () => {
    const result = contract.addHealthRecord(
      accounts.unauthorized,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );
    expect(result).toEqual({ ok: false, value: 200 });
  });

  it("should prevent adding record for non-existent animal", () => {
    const result = contract.addHealthRecord(
      accounts.vet,
      "nonexistent",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );
    expect(result).toEqual({ ok: false, value: 201 });
  });

  it("should prevent invalid record type", () => {
    const result = contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "invalid",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );
    expect(result).toEqual({ ok: false, value: 203 });
  });

  it("should allow owner to update record status", () => {
    contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );

    const update = contract.updateHealthRecordStatus(accounts.farmer, "animal123", 1, "confirmed");
    expect(update).toEqual({ ok: true, value: true });

    const record = contract.getHealthRecord("animal123", 1);
    expect(record.value?.status).toBe("confirmed");
  });

  it("should prevent non-owner from updating status", () => {
    contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );

    const update = contract.updateHealthRecordStatus(accounts.vet, "animal123", 1, "confirmed");
    expect(update).toEqual({ ok: false, value: 200 });
  });

  it("should allow authorized vet to update health record", () => {
    contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );

    const update = contract.updateHealthRecord(
      accounts.vet,
      "animal123",
      1,
      "Minor infection",
      "Antibiotics",
      "Cough",
      "Updated after re-examination"
    );
    expect(update).toEqual({ ok: true, value: true });

    const record = contract.getHealthRecord("animal123", 1);
    expect(record).toEqual({
      ok: true,
      value: expect.objectContaining({
        diagnosis: "Minor infection",
        treatment: "Antibiotics",
        symptoms: "Cough",
      }),
    });
  });

  it("should prevent updating non-existent record", () => {
    const update = contract.updateHealthRecord(
      accounts.vet,
      "animal123",
      999,
      "Minor infection",
      "Antibiotics",
      "Cough",
      "Updated"
    );
    expect(update).toEqual({ ok: false, value: 210 });
  });

  it("should pause and unpause contract", () => {
    const pause = contract.pauseContract(accounts.deployer);
    expect(pause).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: true });

    const addDuringPause = contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );
    expect(addDuringPause).toEqual({ ok: false, value: 208 });

    const unpause = contract.unpauseContract(accounts.deployer);
    expect(unpause).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: false });
  });

  it("should prevent non-admin from pausing", () => {
    const pause = contract.pauseContract(accounts.vet);
    expect(pause).toEqual({ ok: false, value: 200 });
  });

  it("should allow admin to change admin", () => {
    const setAdmin = contract.setAdmin(accounts.deployer, accounts.farmer);
    expect(setAdmin).toEqual({ ok: true, value: true });
    expect(contract.getContractAdmin()).toEqual({ ok: true, value: accounts.farmer });
  });

  it("should verify record creator", () => {
    contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      "Routine check"
    );

    const verify = contract.verifyRecordCreator("animal123", 1, accounts.vet);
    expect(verify).toEqual({ ok: true, value: true });

    const verifyWrong = contract.verifyRecordCreator("animal123", 1, accounts.farmer);
    expect(verifyWrong).toEqual({ ok: true, value: false });
  });

  it("should prevent metadata exceeding max length", () => {
    const longMetadata = "a".repeat(501);
    const result = contract.addHealthRecord(
      accounts.vet,
      "animal123",
      "checkup",
      "Healthy",
      "None",
      "No symptoms",
      longMetadata
    );
    expect(result).toEqual({ ok: false, value: 209 });
  });
});
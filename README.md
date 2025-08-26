# 🐄 Blockchain-based Livestock Tracking Ledger

Welcome to a revolutionary system for tracking livestock on the blockchain! This project uses the Stacks blockchain and Clarity smart contracts to create an immutable ledger that records animal health, feed history, ownership, and movements. By providing transparent and tamper-proof data, it helps prevent disease outbreaks like avian flu through early detection, traceability, and compliance enforcement in the agricultural supply chain.

## ✨ Features

📋 Register livestock with unique identifiers and initial data  
🔄 Track ownership transfers securely  
💉 Record vaccinations and health checks immutably  
🍲 Log feed history to monitor nutrition and contamination risks  
🚨 Detect and alert on potential disease patterns  
🌍 Trace animal movements across farms and regions  
🛡️ Verify records for audits and regulatory compliance  
🚫 Prevent fraudulent entries with multi-party validation  
📊 Generate reports on herd health and outbreak risks  
🔒 Role-based access for farmers, vets, and regulators  

## 🛠 How It Works

This project involves 8 smart contracts written in Clarity, each handling a specific aspect of livestock tracking to ensure modularity, security, and scalability. The contracts interact with each other to maintain a cohesive ledger. Here's an overview:

### Core Smart Contracts

1. **FarmerRegistry.clar**: Registers farmers and their farms with verified identities. Functions include `register-farmer` (principal, farm-details) and `get-farmer-info` (principal).

2. **VetRegistry.clar**: Manages veterinarian registrations for authorized health record additions. Includes `register-vet` (principal, credentials) and `is-vet-authorized` (principal).

3. **AnimalRegistry.clar**: Handles the creation of new livestock entries with unique IDs (e.g., based on RFID or ear tags). Key functions: `register-animal` (farmer-principal, animal-id, breed, birth-date) and `get-animal-details` (animal-id).

4. **OwnershipTransfer.clar**: Facilitates secure transfers of animal ownership between farmers. Functions: `transfer-ownership` (animal-id, from-principal, to-principal) and `get-ownership-history` (animal-id).

5. **HealthRecord.clar**: Logs health checks, symptoms, and treatments by authorized vets. Includes `add-health-record` (animal-id, vet-principal, timestamp, health-data) and `get-health-history` (animal-id).

6. **VaccinationRecord.clar**: Tracks vaccinations to ensure compliance and immunity tracking. Functions: `record-vaccination` (animal-id, vet-principal, vaccine-type, date) and `verify-vaccination-status` (animal-id, vaccine-type).

7. **FeedHistory.clar**: Records feed sources, types, and batches to trace potential contamination. Key functions: `add-feed-entry` (animal-id, farmer-principal, feed-type, source, timestamp) and `get-feed-history` (animal-id).

8. **DiseaseAlert.clar**: Analyzes patterns across records to flag potential outbreaks (e.g., multiple symptoms in a region). Functions: `submit-alert` (animal-id, symptom-data) and `get-alerts` (region or farm-id), with automated triggers for notifications.

### For Farmers

- Register your farm and animals using `FarmerRegistry` and `AnimalRegistry`.
- Update ownership via `OwnershipTransfer` when selling or buying livestock.
- Log daily feed using `FeedHistory` to maintain nutrition records.
- Monitor alerts from `DiseaseAlert` to take preventive actions.

Your actions are timestamped and immutable, ensuring traceability from farm to table.

### For Veterinarians

- Get registered in `VetRegistry` to gain authorization.
- Add health and vaccination records using `HealthRecord` and `VaccinationRecord`.
- Contribute to outbreak detection by submitting data to `DiseaseAlert`.

This ensures only qualified professionals can update critical health data.

### For Regulators and Auditors

- Verify any record using read-only functions like `get-health-history` or `get-ownership-history`.
- Query alerts and patterns via `DiseaseAlert` to enforce regulations and respond to outbreaks.
- Audit the entire ledger for compliance without needing trust in intermediaries.

Boom! With this system, disease outbreaks like avian flu can be mitigated through real-time, transparent data sharing, reducing economic losses in agriculture and improving food safety globally.

## 🚀 Getting Started

1. Set up your Stacks development environment with Clarity.
2. Deploy the contracts in order (starting with registries).
3. Interact via the Stacks wallet or Clarity console—e.g., call `(contract-call? .animal-registry register-animal ... )`.
4. Integrate with front-end apps for user-friendly interfaces.

This project solves the real-world problem of opaque supply chains in livestock farming, where lack of traceability leads to rapid disease spread. By leveraging blockchain, it empowers stakeholders with verifiable data to act swiftly!
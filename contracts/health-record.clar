;; HealthRecord.clar
;; Core smart contract for managing livestock health records
;; This contract allows authorized veterinarians and owners to record health checks,
;; symptoms, treatments, and diagnoses, ensuring immutable and traceable health data
;; for disease outbreak prevention and regulatory compliance.

;; Constants
(define-constant ERR-UNAUTHORIZED u200)
(define-constant ERR-ANIMAL-NOT-FOUND u201)
(define-constant ERR-INVALID-ANIMAL-ID u202)
(define-constant ERR-INVALID-RECORD-TYPE u203)
(define-constant ERR-INVALID-DIAGNOSIS u204)
(define-constant ERR-INVALID-TREATMENT u205)
(define-constant ERR-INVALID-SYMPTOMS u206)
(define-constant ERR-INVALID-TIMESTAMP u207)
(define-constant ERR-PAUSED u208)
(define-constant ERR-INVALID-METADATA u209)
(define-constant ERR-RECORD-NOT-FOUND u210)
(define-constant ERR-INVALID-STATUS u211)

(define-constant MAX-DIAGNOSIS-LEN u100)
(define-constant MAX-TREATMENT-LEN u200)
(define-constant MAX-SYMPTOMS-LEN u200)
(define-constant MAX-METADATA-LEN u500)
(define-constant MAX-RECORD-TYPE-LEN u20)

(define-constant RECORD-TYPE-CHECKUP "checkup")
(define-constant RECORD-TYPE-TREATMENT "treatment")
(define-constant RECORD-TYPE-DIAGNOSIS "diagnosis")
(define-constant STATUS-PENDING "pending")
(define-constant STATUS-CONFIRMED "confirmed")
(define-constant STATUS-REJECTED "rejected")

;; Data Maps
(define-map health-records
  { animal-id: (buff 32), record-id: uint }  ;; Unique record ID per animal
  {
    vet: principal,          ;; Veterinarian or owner who added the record
    record-type: (string-ascii 20), ;; e.g., "checkup", "treatment", "diagnosis"
    timestamp: uint,        ;; Block height of record
    diagnosis: (string-utf8 100),   ;; Diagnosis details
    treatment: (string-utf8 200),   ;; Treatment applied
    symptoms: (string-utf8 200),    ;; Observed symptoms
    status: (string-ascii 20),      ;; "pending", "confirmed", "rejected"
    metadata: (string-utf8 500),    ;; Additional notes or JSON-like data
    last-updated: uint
  }
)

(define-map record-counter
  { animal-id: (buff 32) }
  { count: uint }
)

;; Variables
(define-data-var contract-paused bool false)
(define-data-var contract-admin principal tx-sender)

;; Private Functions
(define-private (validate-animal-id (id (buff 32)))
  (and (> (len id) u0) (<= (len id) u32))
)

(define-private (validate-record-type (record-type (string-ascii 20)))
  (or (is-eq record-type RECORD-TYPE-CHECKUP)
      (is-eq record-type RECORD-TYPE-TREATMENT)
      (is-eq record-type RECORD-TYPE-DIAGNOSIS))
)

(define-private (validate-diagnosis (diagnosis (string-utf8 100)))
  (<= (len diagnosis) MAX-DIAGNOSIS-LEN)
)

(define-private (validate-treatment (treatment (string-utf8 200)))
  (<= (len treatment) MAX-TREATMENT-LEN)
)

(define-private (validate-symptoms (symptoms (string-utf8 200)))
  (<= (len symptoms) MAX-SYMPTOMS-LEN)
)

(define-private (validate-metadata (metadata (string-utf8 500)))
  (<= (len metadata) MAX-METADATA-LEN)
)

(define-private (validate-timestamp (timestamp uint))
  (<= timestamp block-height)
)

(define-private (validate-status (status (string-ascii 20)))
  (or (is-eq status STATUS-PENDING)
      (is-eq status STATUS-CONFIRMED)
      (is-eq status STATUS-REJECTED))
)

(define-private (increment-record-counter (animal-id (buff 32)))
  (let ((current-count (default-to u0 (get count (map-get? record-counter { animal-id: animal-id })))))
    (map-set record-counter { animal-id: animal-id } { count: (+ current-count u1) })
    (+ current-count u1)
  )
)

(define-private (is-authorized (animal-id (buff 32)) (caller principal))
  (let ((animal (contract-call? .animal-registry get-animal-details animal-id)))
    (or (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) caller)
        (contract-call? .animal-registry has-permission animal-id caller "update-health"))
  )
)

;; Public Functions
(define-public (add-health-record
  (animal-id (buff 32))
  (record-type (string-ascii 20))
  (diagnosis (string-utf8 100))
  (treatment (string-utf8 200))
  (symptoms (string-utf8 200))
  (metadata (string-utf8 500)))
  (let ((animal (contract-call? .animal-registry get-animal-details animal-id)))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (validate-animal-id animal-id) (err ERR-INVALID-ANIMAL-ID))
    (asserts! (validate-record-type record-type) (err ERR-INVALID-RECORD-TYPE))
    (asserts! (validate-diagnosis diagnosis) (err ERR-INVALID-DIAGNOSIS))
    (asserts! (validate-treatment treatment) (err ERR-INVALID-TREATMENT))
    (asserts! (validate-symptoms symptoms) (err ERR-INVALID-SYMPTOMS))
    (asserts! (validate-metadata metadata) (err ERR-INVALID-METADATA))
    (asserts! (is-authorized animal-id tx-sender) (err ERR-UNAUTHORIZED))
    
    (let ((record-id (increment-record-counter animal-id))
          (timestamp block-height))
      (map-set health-records
        { animal-id: animal-id, record-id: record-id }
        {
          vet: tx-sender,
          record-type: record-type,
          timestamp: timestamp,
          diagnosis: diagnosis,
          treatment: treatment,
          symptoms: symptoms,
          status: STATUS-PENDING,
          metadata: metadata,
          last-updated: timestamp
        }
      )
      (print { event: "health-record-added", animal-id: animal-id, record-id: record-id, vet: tx-sender, record-type: record-type })
      (ok record-id)
    )
  )
)

(define-public (update-health-record-status
  (animal-id (buff 32))
  (record-id uint)
  (new-status (string-ascii 20)))
  (let ((record (map-get? health-records { animal-id: animal-id, record-id: record-id }))
        (animal (contract-call? .animal-registry get-animal-details animal-id)))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-some record) (err ERR-RECORD-NOT-FOUND))
    (asserts! (validate-status new-status) (err ERR-INVALID-STATUS))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    
    (map-set health-records
      { animal-id: animal-id, record-id: record-id }
      (merge (unwrap! record (err ERR-RECORD-NOT-FOUND))
        { status: new-status, last-updated: block-height }))
    (print { event: "health-record-status-updated", animal-id: animal-id, record-id: record-id, new-status: new-status })
    (ok true)
  )
)

(define-public (update-health-record
  (animal-id (buff 32))
  (record-id uint)
  (diagnosis (string-utf8 100))
  (treatment (string-utf8 200))
  (symptoms (string-utf8 200))
  (metadata (string-utf8 500)))
  (let ((record (map-get? health-records { animal-id: animal-id, record-id: record-id }))
        (animal (contract-call? .animal-registry get-animal-details animal-id)))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-some record) (err ERR-RECORD-NOT-FOUND))
    (asserts! (validate-diagnosis diagnosis) (err ERR-INVALID-DIAGNOSIS))
    (asserts! (validate-treatment treatment) (err ERR-INVALID-TREATMENT))
    (asserts! (validate-symptoms symptoms) (err ERR-INVALID-SYMPTOMS))
    (asserts! (validate-metadata metadata) (err ERR-INVALID-METADATA))
    (asserts! (is-authorized animal-id tx-sender) (err ERR-UNAUTHORIZED))
    
    (map-set health-records
      { animal-id: animal-id, record-id: record-id }
      (merge (unwrap! record (err ERR-RECORD-NOT-FOUND))
        {
          diagnosis: diagnosis,
          treatment: treatment,
          symptoms: symptoms,
          metadata: metadata,
          last-updated: block-height
        }))
    (print { event: "health-record-updated", animal-id: animal-id, record-id: record-id, vet: tx-sender })
    (ok true)
  )
)

(define-public (pause-contract)
  (begin
    (asserts! (is-eq tx-sender (var-get contract-admin)) (err ERR-UNAUTHORIZED))
    (var-set contract-paused true)
    (print { event: "contract-paused" })
    (ok true)
  )
)

(define-public (unpause-contract)
  (begin
    (asserts! (is-eq tx-sender (var-get contract-admin)) (err ERR-UNAUTHORIZED))
    (var-set contract-paused false)
    (print { event: "contract-unpaused" })
    (ok true)
  )
)

(define-public (set-admin (new-admin principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-admin)) (err ERR-UNAUTHORIZED))
    (asserts! (not (is-eq new-admin tx-sender)) (err ERR-UNAUTHORIZED))
    (var-set contract-admin new-admin)
    (print { event: "admin-changed", new-admin: new-admin })
    (ok true)
  )
)

;; Read-Only Functions
(define-read-only (get-health-record (animal-id (buff 32)) (record-id uint))
  (map-get? health-records { animal-id: animal-id, record-id: record-id })
)

(define-read-only (get-record-count (animal-id (buff 32)))
  (default-to u0 (get count (map-get? record-counter { animal-id: animal-id })))
)

(define-read-only (is-paused)
  (var-get contract-paused)
)

(define-read-only (get-contract-admin)
  (var-get contract-admin)
)

(define-read-only (verify-record-creator (animal-id (buff 32)) (record-id uint) (creator principal))
  (match (map-get? health-records { animal-id: animal-id, record-id: record-id })
    record (is-eq (get vet record) creator)
    false
  )
)
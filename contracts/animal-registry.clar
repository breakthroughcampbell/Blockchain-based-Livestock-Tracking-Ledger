;; AnimalRegistry.clar
;; Core smart contract for registering and managing basic livestock animal data
;; This contract serves as the foundation for the livestock tracking system,
;; handling unique animal identification, registration, and basic queries.
;; It ensures immutability of core data while allowing controlled updates.

;; Constants
(define-constant ERR-ALREADY-REGISTERED u100)
(define-constant ERR-UNAUTHORIZED u101)
(define-constant ERR-INVALID-ANIMAL-ID u102)
(define-constant ERR-INVALID-BREED u103)
(define-constant ERR-INVALID-GENDER u104)
(define-constant ERR-INVALID-BIRTH-DATE u105)
(define-constant ERR-INVALID-WEIGHT u106)
(define-constant ERR-INVALID-SPECIES u107)
(define-constant ERR-INVALID-LOCATION u108)
(define-constant ERR-ANIMAL-NOT-FOUND u109)
(define-constant ERR-PAUSED u110)
(define-constant ERR-INVALID-STATUS u111)
(define-constant ERR-METADATA-TOO-LONG u112)

(define-constant MAX-BREED-LEN u50)
(define-constant MAX-SPECIES-LEN u50)
(define-constant MAX-LOCATION-LEN u100)
(define-constant MAX-METADATA-LEN u500)
(define-constant MAX-TAGS u10)
(define-constant MAX-TAG-LEN u20)

(define-constant GENDER-MALE "male")
(define-constant GENDER-FEMALE "female")
(define-constant GENDER-OTHER "other")

(define-constant STATUS-ACTIVE "active")
(define-constant STATUS-DECEASED "deceased")
(define-constant STATUS-SOLD "sold")
(define-constant STATUS-RETIRED "retired")

;; Data Maps
(define-map animal-registry
  { animal-id: (buff 32) }  ;; Unique identifier, e.g., RFID hash or ear tag serial
  {
    owner: principal,          ;; Current owner (farmer principal)
    registration-timestamp: uint,
    birth-date: uint,          ;; Unix timestamp or block height approximation
    breed: (string-utf8 50),
    species: (string-utf8 50), ;; e.g., "cattle", "poultry", "swine"
    gender: (string-ascii 10), ;; "male", "female", "other"
    initial-weight: uint,      ;; In grams or appropriate unit
    current-status: (string-ascii 20), ;; "active", "deceased", etc.
    location: (string-utf8 100), ;; Farm or region identifier
    metadata: (string-utf8 500), ;; Additional notes or JSON-like string
    tags: (list 10 (string-ascii 20)), ;; Categorization tags
    last-updated: uint
  }
)

(define-map animal-ownership-history
  { animal-id: (buff 32), sequence: uint }  ;; Sequence for historical owners
  {
    owner: principal,
    transfer-timestamp: uint,
    transfer-reason: (string-utf8 100)
  }
)

(define-map animal-admins
  { animal-id: (buff 32), admin: principal }
  {
    role: (string-ascii 20),  ;; e.g., "vet", "inspector"
    added-at: uint,
    permissions: (list 5 (string-ascii 20))  ;; e.g., ["update-health", "view-private"]
  }
)

(define-map ownership-sequence-counter
  { animal-id: (buff 32) }
  { sequence: uint }
)

;; Variables
(define-data-var contract-paused bool false)
(define-data-var contract-admin principal tx-sender)
(define-data-var total-animals uint u0)

;; Private Functions
(define-private (validate-animal-id (id (buff 32)))
  (and (> (len id) u0) (<= (len id) u32))
)

(define-private (validate-breed (breed (string-utf8 50)))
  (and (> (len breed) u0) (<= (len breed) MAX-BREED-LEN))
)

(define-private (validate-species (species (string-utf8 50)))
  (and (> (len species) u0) (<= (len species) MAX-SPECIES-LEN))
)

(define-private (validate-gender (gender (string-ascii 10)))
  (or (is-eq gender GENDER-MALE) (is-eq gender GENDER-FEMALE) (is-eq gender GENDER-OTHER))
)

(define-private (validate-birth-date (date uint))
  (< date block-height)
)

(define-private (validate-weight (weight uint))
  (> weight u0)
)

(define-private (validate-location (location (string-utf8 100)))
  (<= (len location) MAX-LOCATION-LEN)
)

(define-private (validate-metadata (metadata (string-utf8 500)))
  (<= (len metadata) MAX-METADATA-LEN)
)

(define-private (validate-tags (tags (list 10 (string-ascii 20))))
  (and (<= (len tags) MAX-TAGS)
       (fold (lambda (tag acc) (and acc (<= (len tag) MAX-TAG-LEN))) tags true))
)

(define-private (validate-status (status (string-ascii 20)))
  (or (is-eq status STATUS-ACTIVE) (is-eq status STATUS-DECEASED)
      (is-eq status STATUS-SOLD) (is-eq status STATUS-RETIRED))
)

(define-private (increment-ownership-sequence (animal-id (buff 32)))
  (let ((current-seq (default-to u0 (get sequence (map-get? ownership-sequence-counter { animal-id: animal-id })))))
    (map-set ownership-sequence-counter { animal-id: animal-id } { sequence: (+ current-seq u1) })
    (+ current-seq u1)
  )
)

;; Public Functions
(define-public (register-animal 
  (animal-id (buff 32))
  (breed (string-utf8 50))
  (species (string-utf8 50))
  (gender (string-ascii 10))
  (birth-date uint)
  (initial-weight uint)
  (location (string-utf8 100))
  (metadata (string-utf8 500))
  (tags (list 10 (string-ascii 20))))
  (let ((animal-exists (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (validate-animal-id animal-id) (err ERR-INVALID-ANIMAL-ID))
    (asserts! (validate-breed breed) (err ERR-INVALID-BREED))
    (asserts! (validate-species species) (err ERR-INVALID-SPECIES))
    (asserts! (validate-gender gender) (err ERR-INVALID-GENDER))
    (asserts! (validate-birth-date birth-date) (err ERR-INVALID-BIRTH-DATE))
    (asserts! (validate-weight initial-weight) (err ERR-INVALID-WEIGHT))
    (asserts! (validate-location location) (err ERR-INVALID-LOCATION))
    (asserts! (validate-metadata metadata) (err ERR-METADATA-TOO-LONG))
    (asserts! (validate-tags tags) (err ERR-INVALID-STATUS))  ;; Reusing error for tags
    (asserts! (is-none animal-exists) (err ERR-ALREADY-REGISTERED))
    
    (let ((timestamp block-height))
      (map-set animal-registry
        { animal-id: animal-id }
        {
          owner: tx-sender,
          registration-timestamp: timestamp,
          birth-date: birth-date,
          breed: breed,
          species: species,
          gender: gender,
          initial-weight: initial-weight,
          current-status: STATUS-ACTIVE,
          location: location,
          metadata: metadata,
          tags: tags,
          last-updated: timestamp
        }
      )
      ;; Record initial ownership history
      (map-set animal-ownership-history
        { animal-id: animal-id, sequence: (increment-ownership-sequence animal-id) }
        {
          owner: tx-sender,
          transfer-timestamp: timestamp,
          transfer-reason: u"initial-registration"
        }
      )
      (var-set total-animals (+ (var-get total-animals) u1))
      (print { event: "animal-registered", animal-id: animal-id, owner: tx-sender, timestamp: timestamp })
      (ok true)
    )
  )
)

(define-public (update-animal-status 
  (animal-id (buff 32))
  (new-status (string-ascii 20))
  (reason (string-utf8 100)))
  (let ((animal (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (validate-status new-status) (err ERR-INVALID-STATUS))
    
    (map-set animal-registry 
      { animal-id: animal-id } 
      (merge (unwrap! animal (err ERR-ANIMAL-NOT-FOUND)) 
        { current-status: new-status, last-updated: block-height }))
    (print { event: "status-updated", animal-id: animal-id, new-status: new-status, reason: reason })
    (ok true)
  )
)

(define-public (update-animal-location 
  (animal-id (buff 32))
  (new-location (string-utf8 100)))
  (let ((animal (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (validate-location new-location) (err ERR-INVALID-LOCATION))
    
    (map-set animal-registry 
      { animal-id: animal-id } 
      (merge (unwrap! animal (err ERR-ANIMAL-NOT-FOUND)) 
        { location: new-location, last-updated: block-height }))
    (print { event: "location-updated", animal-id: animal-id, new-location: new-location })
    (ok true)
  )
)

(define-public (transfer-ownership 
  (animal-id (buff 32))
  (new-owner principal)
  (reason (string-utf8 100)))
  (let ((animal (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    
    (let ((timestamp block-height))
      (map-set animal-registry 
        { animal-id: animal-id } 
        (merge (unwrap! animal (err ERR-ANIMAL-NOT-FOUND)) 
          { owner: new-owner, last-updated: timestamp }))
      (map-set animal-ownership-history
        { animal-id: animal-id, sequence: (increment-ownership-sequence animal-id) }
        {
          owner: new-owner,
          transfer-timestamp: timestamp,
          transfer-reason: reason
        }
      )
      (print { event: "ownership-transferred", animal-id: animal-id, from: tx-sender, to: new-owner, reason: reason })
      (ok true)
    )
  )
)

(define-public (add-admin 
  (animal-id (buff 32))
  (admin principal)
  (role (string-ascii 20))
  (permissions (list 5 (string-ascii 20))))
  (let ((animal (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (is-none (map-get? animal-admins { animal-id: animal-id, admin: admin })) (err ERR-ALREADY-REGISTERED))
    
    (map-set animal-admins
      { animal-id: animal-id, admin: admin }
      {
        role: role,
        added-at: block-height,
        permissions: permissions
      }
    )
    (print { event: "admin-added", animal-id: animal-id, admin: admin, role: role })
    (ok true)
  )
)

(define-public (remove-admin 
  (animal-id (buff 32))
  (admin principal))
  (let ((animal (map-get? animal-registry { animal-id: animal-id })))
    (asserts! (not (var-get contract-paused)) (err ERR-PAUSED))
    (asserts! (is-some animal) (err ERR-ANIMAL-NOT-FOUND))
    (asserts! (is-eq (get owner (unwrap! animal (err ERR-ANIMAL-NOT-FOUND))) tx-sender) (err ERR-UNAUTHORIZED))
    
    (map-delete animal-admins { animal-id: animal-id, admin: admin })
    (print { event: "admin-removed", animal-id: animal-id, admin: admin })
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
    (asserts! (not (is-eq new-admin tx-sender)) (err ERR-UNAUTHORIZED)) ;; Prevent setting same admin
    (var-set contract-admin new-admin)
    (print { event: "admin-changed", new-admin: new-admin })
    (ok true)
  )
)

;; Read-Only Functions
(define-read-only (get-animal-details (animal-id (buff 32)))
  (map-get? animal-registry { animal-id: animal-id })
)

(define-read-only (get-ownership-history (animal-id (buff 32)) (sequence uint))
  (map-get? animal-ownership-history { animal-id: animal-id, sequence: sequence })
)

(define-read-only (get-admin-details (animal-id (buff 32)) (admin principal))
  (map-get? animal-admins { animal-id: animal-id, admin: admin })
)

(define-read-only (get-total-animals)
  (var-get total-animals)
)

(define-read-only (is-paused)
  (var-get contract-paused)
)

(define-read-only (get-contract-admin)
  (var-get contract-admin)
)

(define-read-only (get-ownership-sequence (animal-id (buff 32)))
  (default-to u0 (get sequence (map-get? ownership-sequence-counter { animal-id: animal-id })))
)

(define-read-only (verify-owner (animal-id (buff 32)) (owner principal))
  (match (map-get? animal-registry { animal-id: animal-id })
    animal (is-eq (get owner animal) owner)
    false
  )
)

(define-read-only (has-permission (animal-id (buff 32)) (admin principal) (permission (string-ascii 20)))
  (match (map-get? animal-admins { animal-id: animal-id, admin: admin })
    admin-info (is-some (index-of (get permissions admin-info) permission))
    false
  )
)
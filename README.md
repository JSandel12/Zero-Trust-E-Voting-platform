# Zero-Trust Cryptographic E-Voting Platform

*Read this in other languages: [Russian / На русском](#ru)*

A secure, anonymous, and verifiable E-Voting platform prototype built using **David Chaum's RSA Blind Signatures** and **Merkle Tree Auditable Ledgers**. The system utilizes a decoupled microservices architecture to mathematically guarantee voter anonymity while allowing anyone to audit the integrity of the ballot box.

---

## 🚀 Key Features

* **Voter Anonymity (RSA Blind Signatures)**: The Identity Service authenticates the voter and signs their blinded token without ever seeing their actual choice. The client then unblinds the signed token and submits it anonymously to the Ballot Box.
* **Coprimality Checking**: During blinding factor $r$ selection, the client uses an implementation of the Euclidean algorithm to guarantee $\gcd(r, N) = 1$, ensuring a modular inverse exists for perfect unblinding.
* **Public Ledger Auditability (Merkle Trees)**: All votes are stored in a Merkle Tree ledger. Voters can request a **Merkle Inclusion Proof** ($O(\log N)$ size) and verify locally in their browser that their vote has not been altered or deleted.
* **Timeline Consistency**: Historical Merkle Root snapshots are anchored in the database, allowing auditors to run **Consistency Proofs** to mathematically prove the database is append-only and that no past votes were reordered or deleted.
* **Fault Tolerance (Signature Idempotency)**: Prevents voter lock-out due to network disconnects. If a connection drops, the voter can safely retry the signature request with the same blinded token to retrieve the cached signature. Trying to sign a new token results in a `403 Forbidden` block to prevent double-voting.
* **Administrative Security**: Crucial endpoints (closing/reopening elections) are secured with a custom HMAC-SHA256 JWT validation middleware built directly in Go.

---

## 🛠️ Technology Stack

* **Frontend**: React (TypeScript), TailwindCSS, GSAP, Lucide icons.
* **Identity Service**: Python, FastAPI, SQLAlchemy, PostgreSQL, Alembic migrations.
* **Ballot Box Service**: Golang (Gin), GORM, PostgreSQL.
* **Infrastructure**: Docker & Docker Compose.

---

## ⚙️ Quick Start (Docker Deployment)

### Prerequisites
Make sure you have [Docker](https://www.docker.com/) and [Docker Compose](https://docs.docker.com/compose/) installed.

### Launching the Stack
1. Clone the repository and navigate to the project root directory.
2. Build and start the containers:
   ```bash
   docker-compose up --build -d
   ```
3. Once all containers show as healthy, open your browser and navigate to:
   ```
   http://localhost:3000
   ```

---

## 🧪 Demonstration & Testing

### 1. Casting a Vote
1. Register or Log in as a voter (e.g. use a test National ID like `ID-1001` or register a new one).
2. Go to the **Vote** section, choose a candidate, and click **Review & Cast Vote**.
3. Watch the cryptographic pipeline run locally in your browser. Upon completion, click **Verify on Public Ledger** to check your vote in the audit log.

### 2. Performing a Zero-Trust Audit
1. Go to the **Audit** page.
2. Click **Verify Proof** on any vote to open the **Interactive Merkle Proof Visualizer**.
3. Hover over nodes to inspect the tree levels:
   * **Green Node (`YOUR VOTE`)**: The hash of your ballot.
   * **Blue Nodes (`S_1`, `S_2`, etc.)**: Sibling hashes provided by the Ballot Box server.
   * **Purple Nodes**: Intermediate parent hashes calculated dynamically by your browser.
   * **Gold Node (`ROOT`)**: The resulting Merkle Root. If it matches the official public root, your vote is mathematically verified.

### 3. Simulating a Database Tampering Hack
To show how the Zero-Trust architecture detects database tampering:
1. Run this command in your host terminal to simulate a hacker directly editing a database entry to change a candidate name (changing vote ID 1 from Alice to Bob):
   ```bash
   docker exec -it coursecrypto-postgres-1 psql -U postgres -d ballot_db -c "UPDATE votes SET candidate = 'Bob Smith' WHERE id = 1;"
   ```
2. Go back to the **Audit** page in the browser and click **Refresh Ledger**.
3. **Result**: The audit page will immediately show a red warning indicating a tamper alert, and the compromised row (ID 1) will be highlighted in red because the local SHA-256 recalculation failed to match the database's stored hash.
4. To restore the database back to a healthy state, run:
   ```bash
   docker exec -it coursecrypto-postgres-1 psql -U postgres -d ballot_db -c "UPDATE votes SET candidate = 'Alice Johnson' WHERE id = 1;"
   ```

### 4. Administrative Controls (JWT Authentication)
1. Log out as the voter and log in as the electoral committee member:
   * **National ID**: `COMMITTEE-12345`
   * **Password**: `committee_secret_pass`
2. Go to the **Audit** page to see committee controls (e.g., closing/sealing the ballot box and signing the Merkle root).
3. The administration requests are verified securely on the Go backend using a HMAC-SHA256 JWT signature.

---
---

<a name="ru"></a>
# Криптографическая платформа электронного голосования с нулевым доверием (Zero-Trust E-Voting)

Безопасный, анонимный и верифицируемый прототип системы электронного голосования, построенный на базе **слепых подписей RSA Дэвида Чаума** и **аудируемых реестров на деревьях Меркла**. Система использует архитектуру разделенных микросервисов для математической гарантии анонимности избирателей при сохранении возможности полной проверки лога голосования.

---

## 🚀 Ключевые возможности

* **Анонимность избирателя (Слепые подписи RSA)**: Сервис идентификации авторизует избирателя и подписывает его ослепленный токен, не видя реального выбора. Клиент снимает маскирующий множитель и анонимно отправляет бюллетень в Урну голосования.
* **Проверка взаимной простоты (Coprimality)**: При выборе маскирующего множителя $r$ клиент использует алгоритм Евклида для проверки $\gcd(r, N) = 1$, что гарантирует существование модульного обратного элемента для корректного деослепления подписи.
* **Аудируемость реестра (Дерево Меркла)**: Все голоса организованы в виде дерева Меркла. Избиратели могут запросить **доказательство включения Merkle Proof** (размером $O(\log N)$) и прямо в браузере проверить, что их голос не был изменен или удален.
* **Согласованность истории (Consistency)**: Исторические корни дерева Меркла фиксируются в таблице анкеров в БД. Это позволяет аудиторам запрашивать **доказательство согласованности (Consistency Proof)**, доказывающее, что лог является строго дополняемым (append-only) и старые голоса не перезаписывались и не удалялись.
* **Отказоустойчивость (Идемпотентность подписи)**: Предотвращает блокировку избирателя (Voter Lock-Out) при сбоях сети. При обрыве связи избиратель может повторить запрос с тем же ослепленным токеном и получить сохраненную подпись. Запрос подписи для нового токена блокируется (`403 Forbidden`) для исключения двойного голосования.
* **Административная безопасность**: Критические эндпоинты (закрытие/открытие выборов) защищены разработанным с нуля middleware авторизации JWT с подписью HMAC-SHA256 в сервисе Go.

---

## 🛠️ Технологический стек

* **Frontend**: React (TypeScript), TailwindCSS, GSAP, иконки Lucide.
* **Identity Service**: Python, FastAPI, SQLAlchemy, PostgreSQL, миграции Alembic.
* **Ballot Box Service**: Golang (Gin), GORM, PostgreSQL.
* **Инфраструктура**: Docker и Docker Compose.

---

## ⚙️ Быстрый запуск (Развертывание в Docker)

### Требования
Убедитесь, что у вас установлены [Docker](https://www.docker.com/) и [Docker Compose](https://docs.docker.com/compose/).

### Запуск проекта
1. Клонируйте репозиторий и перейдите в корневую папку проекта.
2. Соберите и запустите контейнеры:
   ```bash
   docker-compose up --build -d
   ```
3. После запуска всех контейнеров откройте браузер и перейдите по адресу:
   ```
   http://localhost:3000
   ```

---

## 🧪 Демонстрация и тестирование

### 1. Отправка голоса
1. Зарегистрируйтесь или авторизуйтесь как избиратель (например, используйте тестовый ID `ID-1001` или создайте новый).
2. Перейдите в раздел **Vote**, выберите кандидата и нажмите **Review & Cast Vote**.
3. Наблюдайте за криптографическим процессом на экране. После успешного голосования нажмите **Verify on Public Ledger** для просмотра лога.

### 2. Проведение аудита
1. Перейдите на вкладку **Audit**.
2. Нажмите кнопку **Verify Proof** у любого голоса, чтобы открыть **Интерактивный визуализатор Merkle Proof**.
3. Наведите курсор на узлы дерева для анализа структуры:
   * **Зеленый узел (`YOUR VOTE`)**: Хэш вашего бюллетеня.
   * **Синие узлы (`S_1`, `S_2` и т.д.)**: Соседние хэши (сиблинги), предоставленные сервером.
   * **Фиолетовые узлы**: Промежуточные хэши, рассчитанные браузером.
   * **Желтый узел (`ROOT`)**: Полученный корень дерева. Если он совпадает с публичным корнем, голос успешно проверен.

### 3. Симуляция хакерской атаки (взлом БД)
Для демонстрации выявления фальсификаций:
1. Выполните команду в терминале, чтобы симулировать прямое изменение кандидата в БД злоумышленником (изменение голоса ID 1 с Алисы на Боба):
   ```bash
   docker exec -it coursecrypto-postgres-1 psql -U postgres -d ballot_db -c "UPDATE votes SET candidate = 'Bob Smith' WHERE id = 1;"
   ```
2. Вернитесь на вкладку **Audit** в браузере и нажмите **Refresh Ledger**.
3. **Результат**: Система мгновенно выявит несовпадение и отобразит красное предупреждение (Tamper Detected), а строка ID 1 подсветится красным цветом.
4. Для возврата БД в исходное состояние выполните:
   ```bash
   docker exec -it coursecrypto-postgres-1 psql -U postgres -d ballot_db -c "UPDATE votes SET candidate = 'Alice Johnson' WHERE id = 1;"
   ```

### 4. Административные действия (JWT-авторизация)
1. Выйдите из аккаунта избирателя и войдите как представитель избирательной комиссии:
   * **National ID**: `COMMITTEE-12345`
   * **Password**: `committee_secret_pass`
2. Перейдите во вкладку **Audit**, чтобы увидеть админ-панель (закрытие/открытие выборов, фиксация корня дерева).
3. Все админ-запросы верифицируются на Go-бэкенде с помощью токенов JWT с подписью HMAC-SHA256.

// RSA Blind Signature Utilities using native BigInt

/**
 * Modular exponentiation: (base^exp) % mod
 */
export function power(base: bigint, exp: bigint, mod: bigint): bigint {
  let res = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp % 2n === 1n) res = (res * base) % mod;
    base = (base * base) % mod;
    exp = exp / 2n;
  }
  return res;
}

/**
 * Extended Euclidean Algorithm to find modular inverse
 * Returns x such that (a * x) % m == 1
 */
export function modInverse(a: bigint, m: bigint): bigint {
  let m0 = m;
  let y = 0n, x = 1n;

  if (m === 1n) return 0n;

  while (a > 1n) {
    // q is quotient
    let q = a / m;
    let t = m;

    // m is remainder now, process same as Euclid's algo
    m = a % m;
    a = t;
    t = y;

    // Update y and x
    y = x - q * y;
    x = t;
  }

  // Make x positive
  if (x < 0n) x = x + m0;

  return x;
}

/**
 * Blind a message: m' = (m * r^e) % n
 */
export function blind(m: bigint, r: bigint, e: bigint, n: bigint): bigint {
  const rPowerE = power(r, e, n);
  return (m * rPowerE) % n;
}

/**
 * Unblind a signature: s = (s' * r^-1) % n
 */
export function unblind(sPrime: bigint, r: bigint, n: bigint): bigint {
  const rInverse = modInverse(r, n);
  return (sPrime * rInverse) % n;
}

/**
 * Greatest Common Divisor (GCD) for BigInt
 */
export function gcd(a: bigint, b: bigint): bigint {
  while (b > 0n) {
    const temp = b;
    b = a % b;
    a = temp;
  }
  return a;
}

/**
 * Generate a random bigint within [1, n-1] that is coprime to n (gcd(r, n) == 1)
 */
export function getRandomBigInt(n: bigint): bigint {
  const byteLength = Math.floor(n.toString(16).length / 2) + 1;
  const bytes = new Uint8Array(byteLength);
  let r: bigint;
  do {
    crypto.getRandomValues(bytes);
    let hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    r = BigInt('0x' + hex);
  } while (r <= 0n || r >= n || gcd(r, n) !== 1n);
  return r;
}

/**
 * SHA256 of string, returns hex
 */
export async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

/**
 * Build Merkle Tree locally in the browser.
 * Returns the tree levels where tree[tree.length-1][0] is the root.
 */
export async function buildLocalMerkleTree(leafHashes: string[]): Promise<string[][]> {
  if (leafHashes.length === 0) {
    return [["0000000000000000000000000000000000000000000000000000000000000000"]];
  }

  const tree: string[][] = [];
  let currentLevel = [...leafHashes];
  tree.push(currentLevel);

  while (currentLevel.length > 1) {
    const nextLevel: string[] = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      let right = left;
      if (i + 1 < currentLevel.length) {
        right = currentLevel[i + 1];
      }

      const combined = left + right;
      const combinedHash = await sha256(combined);
      nextLevel.push(combinedHash);
    }
    currentLevel = nextLevel;
    tree.push(currentLevel);
  }

  return tree;
}

/**
 * Verify a Merkle proof against a root hash.
 */
export async function verifyMerkleProof(
  leafHash: string,
  proof: string[],
  rootHash: string,
  leafIndex: number
): Promise<boolean> {
  let currentHash = leafHash;
  let idx = leafIndex;

  for (const sibling of proof) {
    let combined = "";
    if (idx % 2 === 0) {
      combined = currentHash + sibling;
    } else {
      combined = sibling + currentHash;
    }
    currentHash = await sha256(combined);
    idx = Math.floor(idx / 2);
  }

  return currentHash === rootHash;
}

/**
 * Verifies a Merkle Consistency Proof between tree size m and tree size n.
 * Returns true if m is a consistent subset of n, else false.
 */
export async function verifyConsistencyProof(
  m: number,
  n: number,
  oldRoot: string,
  newRoot: string,
  proof: string[]
): Promise<boolean> {
  if (m === n) {
    return oldRoot === newRoot && (!proof || proof.length === 0);
  }
  if (m > n || m <= 0) return false;

  let path = proof ? [...proof] : [];
  let isPowerOf2 = (m & (m - 1)) === 0;

  let fn: string;
  let sn: string;

  if (isPowerOf2) {
    fn = oldRoot;
    sn = oldRoot;
  } else {
    if (path.length === 0) return false;
    fn = path.shift()!;
    sn = fn;
  }

  let k = m;
  let l = n;

  while (k > 0) {
    let p = k & 1;
    let q = l & 1;
    k = k >> 1;
    l = l >> 1;

    if (p === 1) {
      if (path.length === 0) return false;
      let sibling = path.shift()!;
      fn = await sha256(sibling + fn);
      sn = await sha256(sibling + sn);
    } else {
      if (q === 1) {
        if (path.length === 0) return false;
        let sibling = path.shift()!;
        sn = await sha256(sn + sibling);
      }
    }
  }

  return fn === oldRoot && sn === newRoot;
}

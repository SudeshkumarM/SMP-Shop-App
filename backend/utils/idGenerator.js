const CUSTOMER_ID_PREFIX = 'SMP_CST';
const STAFF_ID_PREFIX = 'SMP_STF';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatSequentialCode = (prefix, sequenceNumber, padLength = 4) => {
  const safeNum = Math.max(1, Number(sequenceNumber) || 1);
  return `${prefix}${String(safeNum).padStart(padLength, '0')}`;
};

/**
 * Computes the next sequential positive integer for IDs matching `<prefix><digits>`.
 * Existing legacy records (e.g. `CUST-*`, `STF-*`) are ignored so the new format
 * starts cleanly at `0001` and advances monotonically without colliding.
 */
const getNextSequentialNumber = async (Model, fieldName, prefix) => {
  const pattern = new RegExp(`^${escapeRegex(prefix)}(\\d+)$`, 'i');
  const docs = await Model.find({ [fieldName]: pattern })
    .select(fieldName)
    .lean();

  let maxNum = 0;
  for (const doc of docs) {
    const raw = doc?.[fieldName];
    if (typeof raw !== 'string') continue;
    const match = raw.match(pattern);
    if (!match) continue;
    const parsed = parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }

  return maxNum + 1;
};

const generateNextCustomerId = async (CustomerModel) => {
  const nextSeq = await getNextSequentialNumber(CustomerModel, 'customerId', CUSTOMER_ID_PREFIX);
  return formatSequentialCode(CUSTOMER_ID_PREFIX, nextSeq);
};

const generateNextStaffId = async (StaffModel) => {
  const nextSeq = await getNextSequentialNumber(StaffModel, 'staffId', STAFF_ID_PREFIX);
  return formatSequentialCode(STAFF_ID_PREFIX, nextSeq);
};

const isDuplicateFieldError = (err, fieldName) => {
  if (!err || err.code !== 11000) return false;
  if (err.keyPattern && Object.prototype.hasOwnProperty.call(err.keyPattern, fieldName)) {
    return true;
  }
  if (err.keyValue && Object.prototype.hasOwnProperty.call(err.keyValue, fieldName)) {
    return true;
  }
  return String(err.message || '').includes(fieldName);
};

/**
 * Generates a sequential ID and invokes `createDoc(generatedId)`, retrying with
 * incrementing sequence numbers if concurrent requests hit an E11000 on `idField`.
 */
const createWithSequentialId = async ({
  Model,
  idField,
  prefix,
  padLength = 4,
  createDoc,
  maxRetries = 10
}) => {
  let seq = await getNextSequentialNumber(Model, idField, prefix);
  let lastErr;

  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    let candidate = formatSequentialCode(prefix, seq + attempt, padLength);
    // Double-check existence before insert to skip holes or concurrent inserts fast
    while (await Model.exists({ [idField]: candidate })) {
      seq += 1;
      candidate = formatSequentialCode(prefix, seq + attempt, padLength);
    }

    try {
      return await createDoc(candidate);
    } catch (err) {
      if (isDuplicateFieldError(err, idField)) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error(`Failed to allocate unique ${idField}`);
};

module.exports = {
  CUSTOMER_ID_PREFIX,
  STAFF_ID_PREFIX,
  formatSequentialCode,
  getNextSequentialNumber,
  generateNextCustomerId,
  generateNextStaffId,
  createWithSequentialId
};

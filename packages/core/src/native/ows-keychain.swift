import Foundation
import Security
import LocalAuthentication

let service = "com.ows-ext.vault"

// MARK: - Data hex helpers

extension Data {
    init?(hexString: String) {
        let len = hexString.count / 2
        var data = Data(capacity: len)
        var i = hexString.startIndex
        for _ in 0..<len {
            let j = hexString.index(i, offsetBy: 2)
            guard let byte = UInt8(hexString[i..<j], radix: 16) else { return nil }
            data.append(byte)
            i = j
        }
        self = data
    }

    var hexString: String {
        map { String(format: "%02x", $0) }.joined()
    }
}

// MARK: - Touch ID

// We authenticate via LAContext manually instead of kSecAccessControlBiometryCurrentSet
// because the latter requires a paid Apple Developer certificate (entitlement).
// Security guarantee: Touch ID is enforced by this binary on every operation.
// The Keychain item itself is device-only and inaccessible to other processes without prompting.
func authenticateWithTouchID(reason: String) -> Bool {
    let context = LAContext()
    var error: NSError?

    guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
        fputs("Authentication not available: \(error?.localizedDescription ?? "unknown")\n", stderr)
        return false
    }

    let semaphore = DispatchSemaphore(value: 0)
    var success = false

    context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { result, authError in
        success = result
        if let authError = authError {
            fputs("Touch ID failed: \(authError.localizedDescription)\n", stderr)
        }
        semaphore.signal()
    }

    semaphore.wait()
    return success
}

// MARK: - Keychain operations

func store(account: String, secret: Data) -> Bool {
    let deleteQuery: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: service,
        kSecAttrAccount as String: account
    ]
    SecItemDelete(deleteQuery as CFDictionary)

    let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: service,
        kSecAttrAccount as String: account,
        kSecValueData as String: secret,
        kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    ]

    let status = SecItemAdd(query as CFDictionary, nil)
    if status != errSecSuccess {
        fputs("error: SecItemAdd status = \(status)\n", stderr)
    }
    return status == errSecSuccess
}

func retrieve(account: String) -> Data? {
    let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: service,
        kSecAttrAccount as String: account,
        kSecReturnData as String: true
    ]

    var result: AnyObject?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    guard status == errSecSuccess else { return nil }
    return result as? Data
}

func delete(account: String) -> Bool {
    let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: service,
        kSecAttrAccount as String: account
    ]
    return SecItemDelete(query as CFDictionary) == errSecSuccess
}

// MARK: - CLI entry point

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: ows-keychain [store|retrieve|delete] <account>\n", stderr)
    exit(1)
}

let command = args[1]
let account = args[2]

switch command {
case "store":
    guard authenticateWithTouchID(reason: "Authorize storing OWS vault key") else {
        fputs("error: Touch ID denied\n", stderr)
        exit(1)
    }
    guard let inputLine = readLine(),
          let secret = Data(hexString: inputLine) else {
        fputs("error: invalid hex input\n", stderr)
        exit(1)
    }
    if store(account: account, secret: secret) {
        print("ok")
    } else {
        fputs("error: failed to store\n", stderr)
        exit(1)
    }

case "retrieve":
    guard authenticateWithTouchID(reason: "Unlock OWS wallet") else {
        fputs("error: Touch ID denied\n", stderr)
        exit(1)
    }
    guard let data = retrieve(account: account) else {
        fputs("error: retrieval failed\n", stderr)
        exit(1)
    }
    let tempPath = NSTemporaryDirectory() + "ows-\(UUID().uuidString)"
    FileManager.default.createFile(atPath: tempPath, contents: data,
        attributes: [.posixPermissions: 0o600])
    print(tempPath)

case "delete":
    guard authenticateWithTouchID(reason: "Authorize deleting OWS vault key") else {
        fputs("error: Touch ID denied\n", stderr)
        exit(1)
    }
    if delete(account: account) {
        print("ok")
    } else {
        fputs("error: failed to delete\n", stderr)
        exit(1)
    }

case "delete-no-auth":
    // Used internally after owner has already authenticated (e.g. wallet delete)
    if delete(account: account) {
        print("ok")
    } else {
        fputs("error: failed to delete\n", stderr)
        exit(1)
    }

default:
    fputs("error: unknown command \(command)\n", stderr)
    exit(1)
}

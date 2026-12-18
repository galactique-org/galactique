// Local macOS credential helper. No secret arguments, shell interpolation or UI automation.
#import <AppKit/AppKit.h>
#import <Security/Security.h>
#import <unistd.h>
#import <sys/stat.h>

static int fail(const char *message) {
    fprintf(stderr,"%s\n",message);
    return 1;
}
static NSData *load(NSDictionary *item, OSStatus *status) {
    NSMutableDictionary *query=[item mutableCopy];
    query[(__bridge id)kSecReturnData]=@YES;
    query[(__bridge id)kSecMatchLimit]=(__bridge id)kSecMatchLimitOne;
    CFTypeRef data=NULL;
    *status=SecItemCopyMatching((__bridge CFDictionaryRef)query,&data);
    return CFBridgingRelease(data);
}
int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if(argc!=2)return fail("Choose store or check.");
    NSString *command=[NSString stringWithUTF8String:argv[1]];
    NSDictionary *item=@{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
                         (__bridge id)kSecAttrService:@"com.servicetomorrow.openai",
                         (__bridge id)kSecAttrAccount:@"responses"};
    OSStatus status=0;
    if([command isEqualToString:@"store"]){
        NSString *key=[[[NSPasteboard generalPasteboard] stringForType:NSPasteboardTypeString] stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        if(!key.length)return fail("No text available to this process on the macOS clipboard. Nothing saved.");
        NSPredicate *valid=[NSPredicate predicateWithFormat:@"SELF MATCHES %@",@"sk-[A-Za-z0-9_-]{25,500}"];
        if(![valid evaluateWithObject:key])return fail("Clipboard does not contain a recognized OpenAI key. Nothing saved.");
        NSData *bytes=[key dataUsingEncoding:NSUTF8StringEncoding];
        NSMutableDictionary *entry=[item mutableCopy];
        entry[(__bridge id)kSecValueData]=bytes;
        status=SecItemAdd((__bridge CFDictionaryRef)entry,NULL);
        if(status==errSecDuplicateItem){
            NSData *prior=load(item,&status);
            if(status==0&&![prior isEqualToData:bytes])return fail("A different key is already stored. It was left untouched.");
        }
        if(status!=0){fprintf(stderr,"Keychain write unavailable (%d).\n",(int)status);return 1;}
        NSData *saved=load(item,&status);
        if(status!=0||![saved isEqualToData:bytes])return fail("Could not verify the Keychain item.");
        puts("Verified the clipboard key in the local login Keychain.");
        return 0;
    }
    if(![command isEqualToString:@"check"]&&![command isEqualToString:@"read-for-server"])return fail("Unknown operation.");
    NSData *saved=load(item,&status);
    if(status!=0||!saved.length)return fail("Galactique Keychain item unavailable.");
    if([command isEqualToString:@"check"]){puts("Galactique Keychain item readable.");return 0;}
    struct stat dest;
    if(fstat(STDOUT_FILENO,&dest)!=0||(!S_ISFIFO(dest.st_mode)&&!S_ISSOCK(dest.st_mode)))return fail("A server pipe is required.");
    return fwrite(saved.bytes,1,saved.length,stdout)==saved.length?0:1;
  }
}

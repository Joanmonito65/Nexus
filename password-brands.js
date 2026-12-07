/* Curated, bundled brand/product vocabulary for local password pattern checks.
   This is deliberately local and bounded; it is a useful vocabulary, not an
   exhaustive list of every trademark or proof that a string is compromised. */
(function () {
  'use strict';
  var names = (
    'adobe alibaba aliexpress amd americanexpress amex android apple appstore atari audi avast aws axa ' +
    'badoo baidu bandai bangandolufsen barclays beats behringer benq bestbuy bing bitbucket blackberry ' +
    'blackrock ' +
    'bmw boeing booking bose breville broadcom brother bugatti burberry canon capcom cbs cisco citibank ' +
    'citroen coca-cola cocacola colgate converse corsair costco countryroad cricut dell delltechnologies ' +
    'delta disney discord discovery docker dolby dow duolingo ebay epson eset etsy evernote exxon facebook ' +
    'fendi ferrari fiat fitbit ford fox fujifilm fujitsu gap garmin ge geek squad generali gillette github ' +
    'gitlab gmail goodyear google gucci gulfstream hbo hcl heinz hewlettpackard hp hermes honda hotwheels ' +
    'hpinc huawei hyundai ibm ikea imax instagram intel internetexplorer intuit jaguar janome jeep jimmychoo ' +
    'johndeere johnsonandjohnson johnson johnson jpmorgan jvc kia kickstarter kingston klarna kodak kohl ' +
    'konami korg ktm lacoste lamborghini landrover lego lenovo lexus lg linkedin logitech lotus louisvuitton ' +
    'lyft mac macbook mastercard mcdonalds media markt medtronic mercedes mercedesbenz meta microsoft ' +
    'mini mitsubishi moleskine monday motorola mtv nando nestle netflix nintendo nissan nokia nordstrom nvidia ' +
    'nyx oculus oracle oreo panasonic paramount patagonia paypal pepsi peugeot philips porsche prada pringles ' +
    'puma qualcomm quiksilver reebok reuters rimowa ring riotgames roku rollsroyce roomba royalcanin salesforce ' +
    'samsung sandbox sap sega seiko shell sherwinwilliams shopify siemens skoda skype slack snap snapchat ' +
    'sony soundcloud spotify square square enix squarespace starbucks starlink starwars steam subaru tcl tesla ' +
    'thebodyshop tiktok tmobile toyota toysrus triumph ubisoft uber ubuntu underarmour under armour unilever ' +
    'unitedairlines ups usbank verizon visa volkswagen volvo walmart warnerbros waze weber wechat weebly ' +
    'whatsapp whirlpool wikipedia windows wix wordpress xbox xerox yahoo yamaha yelp youtube zara zoom ' +
    'acer activision adp airbnb airbus airfrance airtable aldi alstom amc amtrak anchor anker anthropic ' +
    'arm armani asus autodesk bbc bayer benetton beringer blackstone blizzard bluecross blueorigin boehringer ' +
    'bookingcom bp braun brewers brex brinks brita britishairways bruschetta burton cadillac calvinklein ' +
    'cambridgeaudio carhartt carrefour cartier caterpillar celine chase chevrolet chipotle chanel chiquita ' +
    'chrysler clinique cloudflare cnbc cnn coach comcast commodore conair continental corning creality cta ' +
    'dacia daf danone databricks decathlon deloitte denon deviantart dior directv discover disneyplus dji ' +
    'docusign drmartens dropbox dynabook easyjet electrolux emirates etihad experian express fedex fidelity ' +
    'fidelityinvestments figma fiverr flextone footlocker fortnite fossil fourseasons frontier funko gamestop ' +
    'gatorade geico generalmotors genentech gillette glossier godaddy goodreads googlecloud googlepixel ' +
    'grandmarnier greatwall greenpeace groupon guinness h and m hm h&m hallmark harborfreight harley-davidson ' +
    'harley davidson hasbro havana hertz hilton hisense hitachi hollister homedepot home depot honeywell ' +
    'hulu hummer iberia id software indeed infiniti ing intelbras intercontinental isuzu jacobs jbl jetblue ' +
    'jetbrains jimbeam joann jollibee juniper networks just eat kaiser kappa kelloggs kenwood kia kitchenaid ' +
    'kpmg kroger lacie lancome lastpass levis lexmark lidl lilly lufthansa lyreco magnolia mailchimp manchester ' +
    'marriott marvel mastercard mckinsey metlife michelin mike microsoft365 mitsubishi motors moen moody ' +
    'mozilla msi nespresso newbalance new balance newegg newyorktimes nyt nissan nordvpn northface north face ' +
    'norton npr oatly olympus opel oppo orange oraclecloud otterbox overstock paramountplus paypal paypalme ' +
    'peloton penguin penguinrandomhouse pentair petco petsmart pioneer pinterest playstation polaroid popeyes ' +
    'potterybarn priceline primark progressive proxmox publix purina quicken quickbooks rackspace raiffeisen ' +
    'rayban ray-ban redbull red bull redhat red hat reddit redfin redwood relay roblox rolex ross royce rothschild ' +
    'sainsburys salomon santander saxo scania schwab schwinn scotiabank sears seat servicenow shellenergy ' +
    'sheraton signet skf skims skyscanner sonos sony playstation spacex speedo splunk springer sprout social ' +
    'staples statefarm subway swatch t-mobile t-mobile tarmac taylor swift tefal telekom telus temu tesco ' +
    'thomsonreuters tiffany tommyhilfiger tommy hilfiger tony hawk toshiba totalenergies trek truereligion ' +
    'tupperware turkishairlines twilio twitch twitter uhaul ubiquiti ulta unicef unionpay united airlines ' +
    'unitedhealth ups usaa valerian veritas vimeo virgin virginatlantic virginmedia vodafone volkswagen vw ' +
    'volkswagenag volkswagen volkswagenbus wacom warbyparker warby parker wayfair webex westernunion wix ' +
    'workday wyndham xiaomi xfinity yvesrocher zappos zendesk zillow zippo zte zyxel ' +
    'airpods airtag applemusic applewatch appletv applepay applecard icloud iphone ipad imac macbookpro ' +
    'macbookair ipod iclouddrive microsoftoffice microsoft365 office365 outlook onedrive onenote windows11 ' +
    'windows10 windowsxp surface azure xboxlive xboxseries playstation5 ps5 ps4 nintendo switch nintendoswitch ' +
    'galaxy galaxywatch galaxybuds galaxy s23 galaxy s24 galaxy s25 smartthings googlepixel pixel chromebook ' +
    'googlehome googleassistant googleworkspace googlemaps googlechrome google drive googledrive googlephotos ' +
    'googlepay youtube music youtube premium youtube music youtube kids facebook messenger metaquest threads ' +
    'instagram reels whatsapp business tiktok shop tiktokmusic linkedin learning linkedin premium amazon prime ' +
    'amazon web services primevideo kindle alexa firetv audible ring doorbell amazon echo amazonbasics ' +
    'samsung galaxy samsungpay samsunghealth samsungtv samsungsmartthings samsung electronics ' +
    'nikeair jordan nike jordan adidas originals adidas yeezy reebok classics puma suede newbalance 574 ' +
    'cocacola zero dietcoke fanta sprite drpepper pepsi max pepsimax mountain dew gatorade redbull monster ' +
    'starbucks coffee dunkin baskinrobbins dairyqueen taco bell tacobell kfc kentuckyfriedchicken burgerking ' +
    'wendys chipotle mcdonalds bigmac dominos domino pizza hut littlecaesars papa johns popeyes chickfila ' +
    'disneyland disneyworld disneyplus pixar marvel studios marvel cinematic universe star wars lucasfilm ' +
    'warner bros warnerbros hbo max hbomax paramount plus paramountplus universal pictures universal studios ' +
    'sony pictures sony music playstation network sonybravia sonyalpha canon eos nikon z nikon canon powershot ' +
    'toyota corolla camry prius rav4 landcruiser lexus honda civic accord crv nissan altima sentra tesla model3 ' +
    'tesla modely modelx models cybertruck ford mustang f150 bronco chevrolet silverado corvette volkswagen golf ' +
    'bmw m3 mercedes benz mercedesbenz audi quattro porsche 911 jeep wrangler subaru outback hyundai sonata ' +
    'lego technic lego city lego friends lego starwars lego ninjago hot wheels hotwheels matchbox barbie fisherprice ' +
    'mattel hasbro transformers nerf playdoh playstation xbox nintendo sega atari roblox minecraft fortnite ' +
    'steam deck steamdeck epicgames epic games riotgames leagueoflegends league of legends valorant overwatch ' +
    'blizzard entertainment activision callofduty call of duty rockstar games rockstargames grandtheftauto gta ' +
    'ubisoft assassin creed assassinscreed ea sports easports fifa ea fc battlefield sims thesims electronicarts ' +
    'unity unrealengine unreal engine godot gameboy nintendo ds nintendo 3ds nintendo64 nintendo64 supernintendo ' +
    'airbnb experiences bookingcom expedia tripadvisor hotelscom kayak marriott bonvoy hilton honors hyatt ' +
    'delta airlines united airlines southwest jetblue american airlines alaska airlines lufthansa qatar airways ' +
    'fedex express ups store usps dhl royalmail canada post australia post postal service ' +
    'visa checkout mastercard worldpay american express discover card paypal venmo cashapp cash app zelle ' +
    'stripe square payoneer revolut wise monzo chime robinhood fidelity schwab vanguard blackrock jpmorgan ' +
    'bankofamerica bank of america wells fargo citibank citi hsbc barclays santander chase capitalone capital one'
  ).toLowerCase().split(/\s+/).filter(Boolean);
  var ignored = new Set(['h', 'and', 'the', 'of', 'on', 'a', 'max', 'z', 'ds', 'm3', 'ps5', 'ps4']);
  var unique = Array.from(new Set(names.map(function (name) { return name.replace(/[^a-z0-9]/g, ''); }).filter(function (name) { return name.length >= 3 && !ignored.has(name); })));
  var lookup = new Set(unique);

  function normalize(value) {
    return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  function findMatches(input) {
    var source = String(input || '');
    var points = source.length > 256
      ? Array.from(source.slice(0, 256)).slice(0, 128).concat(Array.from(source.slice(-256)).slice(-128))
      : Array.from(source);
    var text = points.join('');
    var words = text.match(/[\p{L}\p{N}]+/gu) || [];
    var matches = new Set();
    words.forEach(function (word) {
      var parts = word.match(/(?:[A-Z]?[a-z]+|[A-Z]+(?=[A-Z][a-z]|$)|\d+)/g) || [word];
      parts.forEach(function (part) {
        var key = normalize(part);
        if (lookup.has(key)) matches.add(key);
      });
    });
    return Array.from(matches).slice(0, 20);
  }
  window.NEXUSPasswordBrands = {findMatches: findMatches, normalize: normalize, count: unique.length};
}());

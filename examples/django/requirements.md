parse_date accepts a leap day in 2024.
parse_date rejects February 29 in 2023 with ValueError.
parse_date returns None for unrelated text.
parse_date accepts a compact YYYYMMDD date.
parse_time parses microseconds exactly.
parse_time ignores UTC offsets.
parse_time raises ValueError for hour 25.
parse_datetime parses Z as UTC.
parse_datetime retains a +05:30 offset.
parse_datetime returns None for nonsense.
parse_duration accepts 2 days plus 03:04:05.
parse_duration parses ISO PT1H30M.
parse_duration supports a negative ISO duration.
parse_duration handles a comma decimal separator in seconds.
parse_duration returns None for prose.
duration_string prints 65 seconds as 00:01:05.
duration_string preserves nonzero microseconds using six digits.
duration_iso_string prefixes negative durations with a minus.
duration_microseconds converts one day exactly.
duration_microseconds returns minus one for negative one microsecond.
MultiValueDict returns the last value on direct lookup.
MultiValueDict getlist preserves insertion order.
MultiValueDict getlist returns a copy.
MultiValueDict get returns a default for a missing key.
MultiValueDict appendlist adds without replacing.
MultiValueDict update appends values.
MultiValueDict dict returns scalar last values.
MultiValueDict setlist replaces previous values.
MultiValueDict missing key access raises MultiValueDictKeyError.
MultiValueDict copy isolates subsequent appends.
QueryDict decodes plus signs as spaces.
QueryDict preserves repeated key order in getlist.
QueryDict is immutable by default.
QueryDict copy is mutable.
QueryDict urlencode escapes ampersands in values.
QueryDict parses empty values as empty strings.
QueryDict decodes percent-encoded UTF-8.
QueryDict fromkeys preserves repeated keys.
QueryDict urlencode accepts slash as safe.
QueryDict mutable pop returns all values.
HttpResponse defaults to status 200.
HttpResponse converts text content to UTF-8 bytes.
HttpResponse header lookup ignores case.
HttpResponse rejects line breaks in header values.
HttpResponse write appends data.
HttpResponseRedirect uses status 302.
HttpResponsePermanentRedirect uses status 301.
JsonResponse defaults to application/json.
JsonResponse rejects list data by default.
JsonResponse accepts a list with safe=False.
slugify lowercases and joins words with hyphens.
slugify transliterates café to cafe by default.
slugify preserves Chinese characters with allow_unicode enabled.
slugify collapses repeated hyphens.
slugify trims outer underscores.
get_valid_filename replaces internal spaces with underscores.
get_valid_filename rejects a filename consisting of two dots.
capfirst uppercases only the first letter.
Truncator words adds an ellipsis on truncation.
Truncator chars leaves short strings intact.
escape replaces ampersand with an HTML entity.
escape encodes both angle brackets.
conditional_escape preserves marked safe HTML.
strip_tags retains the text inside nested tags.
format_html escapes unsafe argument values.
format_html preserves marked safe arguments.
format_html_join inserts the specified separator.
linebreaks splits paragraphs on a blank line.
strip_spaces_between_tags removes whitespace between adjacent tags.
json_script escapes a literal less-than character in JSON data.
force_str decodes UTF-8 bytes.
force_bytes encodes a Unicode string as UTF-8.
force_str preserves None with strings_only=True.
smart_str decodes ASCII bytes to text.
iri_to_uri percent-encodes spaces.
iri_to_uri preserves existing percent escapes.
uri_to_iri decodes percent-encoded Unicode.
filepath_to_uri converts backslashes to forward slashes.
escape_uri_path percent-encodes spaces and preserves slashes.
force_str can replace malformed UTF-8 with the replacement character.
int_to_base36 converts 35 to z.
int_to_base36 rejects negative integers.
base36_to_int accepts uppercase letters.
base36_to_int rejects input longer than 13 characters.
urlencode with doseq expands lists into repeated parameters.
urlencode rejects None values.
http_date renders epoch zero in GMT.
parse_http_date converts the epoch GMT date to zero.
parse_http_date_safe returns None for nonsense.
content_disposition_header returns attachment when no filename is provided and attachment is requested.
ValidationError preserves a list of messages.
ValidationError message_dict retains field names.
EmailValidator accepts a normal example.org address.
EmailValidator rejects an address without an at sign.
MinValueValidator accepts the exact minimum.
MaxValueValidator rejects a value above the limit.
MinLengthValidator rejects a short string.
MaxLengthValidator accepts a string at the limit.
validate_slug accepts underscores and digits.
validate_slug rejects spaces.

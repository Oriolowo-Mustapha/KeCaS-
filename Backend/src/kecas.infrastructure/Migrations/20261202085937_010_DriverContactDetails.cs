using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace kecas.infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class _010_DriverContactDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "contact_email",
                table: "drivers",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "name",
                table: "drivers",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "phone",
                table: "drivers",
                type: "character varying(32)",
                maxLength: 32,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "contact_email",
                table: "drivers");

            migrationBuilder.DropColumn(
                name: "name",
                table: "drivers");

            migrationBuilder.DropColumn(
                name: "phone",
                table: "drivers");
        }
    }
}
